import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  PanResponder,
  Platform,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../context/ThemeContext';

/**
 * Smooths raw touch points into a continuous SVG path using quadratic Bézier midpoint interpolation.
 * This completely eliminates corner jaggedness and gives a natural, fluid signature line.
 */
function pointsToSmoothSvgPath(points) {
  if (!points || points.length === 0) return '';
  if (points.length === 1) {
    const p0 = points[0];
    return `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} L ${(p0.x + 0.5).toFixed(1)} ${(p0.y + 0.5).toFixed(1)}`;
  }
  if (points.length === 2) {
    return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)} L ${points[1].x.toFixed(1)} ${points[1].y.toFixed(1)}`;
  }

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = ((points[i].x + points[i + 1].x) / 2).toFixed(1);
    const midY = ((points[i].y + points[i + 1].y) / 2).toFixed(1);
    d += ` Q ${points[i].x.toFixed(1)} ${points[i].y.toFixed(1)}, ${midX} ${midY}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export default function FingerSignaturePad({
  onSignatureChange,
  initialPaths,
  height = 140,
  signerRole = 'Signer', // 'Advocate' | 'Citizen'
  signerName = '',
}) {
  const { theme, isDark } = useAppTheme();
  const [strokes, setStrokes] = useState(() => (Array.isArray(initialPaths) ? initialPaths : []));
  const [currentStroke, setCurrentStroke] = useState('');

  const strokesRef = useRef(Array.isArray(initialPaths) ? initialPaths : []);
  const currentPointsRef = useRef([]);
  const canvasRef = useRef(null);
  const canvasSizeRef = useRef({ width: 320, height });
  const onSignatureChangeRef = useRef(onSignatureChange);
  const rafRef = useRef(null);

  useEffect(() => {
    onSignatureChangeRef.current = onSignatureChange;
  }, [onSignatureChange]);

  useEffect(() => {
    canvasSizeRef.current.height = height;
  }, [height]);

  // Sync with initialPaths if passed and changed externally
  useEffect(() => {
    if (Array.isArray(initialPaths) && initialPaths !== strokesRef.current) {
      strokesRef.current = initialPaths;
      setStrokes(initialPaths);
      setCurrentStroke('');
      currentPointsRef.current = [];
    }
  }, [initialPaths]);

  const flushStrokeFrame = () => {
    if (rafRef.current !== null) return;
    const schedule =
      typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame
        : (cb) => setTimeout(cb, 16);
    rafRef.current = schedule(() => {
      rafRef.current = null;
      if (currentPointsRef.current.length > 0) {
        setCurrentStroke(pointsToSmoothSvgPath(currentPointsRef.current));
      }
    });
  };

  const cancelScheduledFrame = () => {
    if (rafRef.current !== null) {
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current);
      } else {
        clearTimeout(rafRef.current);
      }
      rafRef.current = null;
    }
  };

  const startStroke = (rawX, rawY) => {
    const maxW = canvasSizeRef.current.width || 320;
    const maxH = canvasSizeRef.current.height || height;
    const x = clamp(rawX, 0, maxW);
    const y = clamp(rawY, 0, maxH);
    currentPointsRef.current = [{ x, y }];
    setCurrentStroke(pointsToSmoothSvgPath(currentPointsRef.current));
  };

  const appendStrokePoint = (rawX, rawY, immediate = false) => {
    const maxW = canvasSizeRef.current.width || 320;
    const maxH = canvasSizeRef.current.height || height;
    const x = clamp(rawX, 0, maxW);
    const y = clamp(rawY, 0, maxH);

    const pts = currentPointsRef.current;
    if (!pts || pts.length === 0) {
      currentPointsRef.current = [{ x, y }];
      setCurrentStroke(pointsToSmoothSvgPath(currentPointsRef.current));
      return;
    }

    const last = pts[pts.length - 1];
    const dx = x - last.x;
    const dy = y - last.y;
    // Suppress micro-jitter less than 1.5px while capturing curves cleanly
    if (dx * dx + dy * dy < 2.25) {
      return;
    }

    pts.push({ x, y });
    if (immediate) {
      setCurrentStroke(pointsToSmoothSvgPath(pts));
    } else {
      flushStrokeFrame();
    }
  };

  const commitStroke = () => {
    cancelScheduledFrame();
    const pts = currentPointsRef.current;
    if (pts && pts.length > 0) {
      const finalD = pointsToSmoothSvgPath(pts);
      const updated = [...strokesRef.current, finalD];
      strokesRef.current = updated;
      setStrokes(updated);
      setCurrentStroke('');
      currentPointsRef.current = [];
      if (onSignatureChangeRef.current) {
        onSignatureChangeRef.current(updated);
      }
    }
  };

  // On Web (mobile & desktop browsers), attach native Pointer & non-passive Touch listeners
  // so browser scrolling/panning never cancels finger strokes mid-signature.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = canvasRef.current;
    if (!el || typeof el.addEventListener !== 'function') return;

    let activePointerId = null;

    const getCoords = (clientX, clientY) => {
      const rect = el.getBoundingClientRect();
      canvasSizeRef.current = { width: rect.width || 320, height: rect.height || height };
      return {
        x: clientX - rect.left,
        y: clientY - rect.top,
      };
    };

    const handlePointerDown = (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (activePointerId !== null) return;
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();

      activePointerId = e.pointerId;
      try {
        el.setPointerCapture?.(e.pointerId);
      } catch (_) {}

      const { x, y } = getCoords(e.clientX, e.clientY);
      startStroke(x, y);
    };

    const handlePointerMove = (e) => {
      if (e.pointerId !== activePointerId) return;
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();

      const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
      if (events && events.length > 0) {
        for (let i = 0; i < events.length; i++) {
          const { x, y } = getCoords(events[i].clientX, events[i].clientY);
          appendStrokePoint(x, y, false);
        }
      } else {
        const { x, y } = getCoords(e.clientX, e.clientY);
        appendStrokePoint(x, y, false);
      }
    };

    const handlePointerEnd = (e) => {
      if (e.pointerId !== activePointerId) return;
      if (e.cancelable) e.preventDefault();
      activePointerId = null;
      try {
        if (el.hasPointerCapture?.(e.pointerId)) {
          el.releasePointerCapture(e.pointerId);
        }
      } catch (_) {}
      commitStroke();
    };

    // Non-passive touch blocker guarantees Chrome/Safari mobile won't hijack gesture to scroll
    const blockTouchScroll = (e) => {
      if (e.cancelable) e.preventDefault();
    };

    el.addEventListener('pointerdown', handlePointerDown, { passive: false });
    el.addEventListener('pointermove', handlePointerMove, { passive: false });
    el.addEventListener('pointerup', handlePointerEnd);
    el.addEventListener('pointercancel', handlePointerEnd);
    el.addEventListener('lostpointercapture', handlePointerEnd);
    el.addEventListener('touchstart', blockTouchScroll, { passive: false });
    el.addEventListener('touchmove', blockTouchScroll, { passive: false });

    return () => {
      cancelScheduledFrame();
      el.removeEventListener('pointerdown', handlePointerDown);
      el.removeEventListener('pointermove', handlePointerMove);
      el.removeEventListener('pointerup', handlePointerEnd);
      el.removeEventListener('pointercancel', handlePointerEnd);
      el.removeEventListener('lostpointercapture', handlePointerEnd);
      el.removeEventListener('touchstart', blockTouchScroll);
      el.removeEventListener('touchmove', blockTouchScroll);
    };
  }, [height]);

  // On Native (iOS/Android), PanResponder locks gesture ownership against parent ScrollViews/Modals
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        startStroke(locationX, locationY);
      },
      onPanResponderMove: (evt) => {
        const { locationX, locationY, touches } = evt.nativeEvent;
        if (touches && touches.length > 1) return;
        appendStrokePoint(locationX, locationY, true);
      },
      onPanResponderRelease: () => {
        commitStroke();
      },
      onPanResponderTerminate: () => {
        commitStroke();
      },
    })
  ).current;

  const handleUndo = () => {
    if (strokesRef.current.length === 0) return;
    const updated = strokesRef.current.slice(0, -1);
    strokesRef.current = updated;
    setStrokes(updated);
    setCurrentStroke('');
    if (onSignatureChangeRef.current) {
      onSignatureChangeRef.current(updated);
    }
  };

  const handleClear = () => {
    cancelScheduledFrame();
    strokesRef.current = [];
    currentPointsRef.current = [];
    setStrokes([]);
    setCurrentStroke('');
    if (onSignatureChangeRef.current) {
      onSignatureChangeRef.current([]);
    }
  };

  const hasSignature = strokes.length > 0 || Boolean(currentStroke);

  const webCanvasStyle =
    Platform.OS === 'web'
      ? {
          touchAction: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          WebkitTouchCallout: 'none',
          cursor: 'crosshair',
        }
      : null;

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.signerBadge}>
          <Text style={styles.signerRoleText}>{signerRole.toUpperCase()} SIGNATURE PAD</Text>
        </View>
        <View style={styles.headerActions}>
          {strokes.length > 0 && (
            <TouchableOpacity
              onPress={handleUndo}
              style={styles.undoBtn}
              activeOpacity={0.7}
            >
              <Text style={styles.undoBtnText}>Undo</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={handleClear}
            style={[styles.clearBtn, { opacity: hasSignature ? 1 : 0.4 }]}
            disabled={!hasSignature}
            activeOpacity={0.7}
          >
            <Text style={styles.clearBtnText}>Clear</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View
        ref={canvasRef}
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          if (w > 0 && h > 0) {
            canvasSizeRef.current = { width: w, height: h };
          }
        }}
        style={[
          styles.padCanvas,
          {
            height,
            backgroundColor: isDark ? 'rgba(20, 10, 4, 0.75)' : '#FAF8F5',
            borderColor: hasSignature
              ? '#FF9500'
              : isDark
              ? 'rgba(255, 160, 40, 0.3)'
              : 'rgba(234, 88, 12, 0.25)',
          },
          webCanvasStyle,
        ]}
        {...(Platform.OS !== 'web' ? panResponder.panHandlers : {})}
      >
        <Svg width="100%" height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
          {strokes.map((d, index) => (
            <Path
              key={`stroke-${index}`}
              d={d}
              stroke={isDark ? '#FFA726' : '#EA580C'}
              strokeWidth={3}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          {Boolean(currentStroke) && (
            <Path
              d={currentStroke}
              stroke={isDark ? '#FFA726' : '#EA580C'}
              strokeWidth={3}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </Svg>

        {!hasSignature && (
          <View style={styles.watermarkContainer} pointerEvents="none">
            <Text
              style={[
                styles.watermarkText,
                {
                  color: isDark
                    ? 'rgba(255, 220, 180, 0.4)'
                    : 'rgba(100, 70, 50, 0.4)',
                },
              ]}
            >
              Sign here with your finger
            </Text>
            <View
              style={[
                styles.guideline,
                {
                  borderColor: isDark
                    ? 'rgba(255, 160, 40, 0.2)'
                    : 'rgba(234, 88, 12, 0.2)',
                },
              ]}
            />
          </View>
        )}
      </View>

      <View style={styles.footerRow}>
        <Text
          style={[
            styles.footerText,
            { color: isDark ? 'rgba(255, 220, 180, 0.6)' : '#7C6859' },
          ]}
        >
          {hasSignature
            ? `${strokes.length + (currentStroke ? 1 : 0)} stroke(s) recorded`
            : 'Touch and draw your legal mark above'}
        </Text>
        {signerName ? (
          <Text style={[styles.signerName, { color: theme.textPrimary }]}>
            {signerName}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  signerBadge: {
    backgroundColor: 'rgba(255, 149, 0, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 160, 40, 0.3)',
  },
  signerRoleText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#FFB74D',
    letterSpacing: 0.5,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  undoBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  undoBtnText: {
    fontSize: 11,
    color: '#FCD34D',
    fontWeight: '700',
  },
  clearBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  clearBtnText: {
    fontSize: 11,
    color: '#FF9500',
    fontWeight: '700',
  },
  padCanvas: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  watermarkContainer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  watermarkText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
    marginBottom: 16,
  },
  guideline: {
    width: '80%',
    borderBottomWidth: 1,
    borderStyle: 'solid',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  footerText: {
    fontSize: 10.5,
    fontStyle: 'italic',
  },
  signerName: {
    fontSize: 11,
    fontWeight: '700',
  },
});
