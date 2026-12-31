import type {Metadata, Viewport} from 'next';
import {Outfit, Plus_Jakarta_Sans, JetBrains_Mono} from 'next/font/google';
import './globals.css';

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-outfit',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono-tech',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'AeroTrainer — 3D Quadcopter Simulator',
  description:
    'A lightweight, mobile-first 3D quadcopter flight simulator built with Three.js primitive shapes, dual third-person and gimbal FPV cameras, responsive touch joysticks, haptic feedback, customizable HUD toggles, and interactive free-flight physics.',
  openGraph: {
    title: 'AeroTrainer — 3D Quadcopter Simulator',
    description:
      'Learn real-world drone controls in a richly detailed 3D coastal training park with dual camera views, gimbal control, touch joysticks, and interactive physics.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'AeroTrainer — 3D Quadcopter Simulator',
    description:
      'Learn real-world drone controls in a richly detailed 3D coastal training park with dual camera views, gimbal control, touch joysticks, and interactive physics.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#0e1726',
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body
        data-state="title"
        className="font-sans bg-[#0e1726] text-slate-100 antialiased overflow-hidden select-none"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
