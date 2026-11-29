import { ScrollViewStyleReset } from 'expo-router/html';
import { type PropsWithChildren } from 'react';

/**
 * Root HTML template for Expo Router web build.
 * Locks the mobile web viewport to prevent unwanted horizontal zooming,
 * side gaps, and page blowing out on mobile browsers (Chrome / Safari).
 */
export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover"
        />
        <title>Barq-e-Insaf</title>

        {/* Expo's built-in reset */}
        <ScrollViewStyleReset />

        {/* Strict Viewport & Responsive Containment Styles */}
        <style
          dangerouslySetInnerHTML={{
            __html: `
              html, body {
                width: 100% !important;
                max-width: 100% !important;
                overflow-x: hidden !important;
                margin: 0 !important;
                padding: 0 !important;
                background-color: #0A0402 !important;
                -webkit-text-size-adjust: 100%;
                touch-action: pan-y;
              }
              body {
                overflow-y: auto !important;
                overflow-x: hidden !important;
                position: relative !important;
              }
              #root {
                display: flex !important;
                flex-direction: column !important;
                height: 100% !important;
                width: 100% !important;
                max-width: 100% !important;
                overflow-x: hidden !important;
                position: relative !important;
                background-color: #0A0402 !important;
              }
            `,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
