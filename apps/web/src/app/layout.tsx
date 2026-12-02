import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import '@aurevane/ui/styles.css'

import { AudioProvider } from '@/components/audio/audio-provider'
import { brandMark, brandSocialImage } from '@/media/branding'

import './globals.css'
import './pv1e-shell-fixes.css'
import './mobile-ui-batch.css'
import './portrait-ratio-standardization.css'
import './desktop-readability.css'
import './desktop-page-fit.css'
import './mobile-readability.css'
import './concept-shell.css'
import './profile-ui-readability-pass.css'
import './sitewide-layout-v2.css'
import './approved-adventure.css'
import './approved-mist.css'

const title = 'AUREVANE'
const description = 'A persistent online tactical fantasy RPG.'

export const metadata: Metadata = {
  metadataBase: new URL('https://aurevane-rpg.com'),
  title,
  description,
  icons: {
    icon: {
      url: '/media/art/branding/aurevane-favicon-v02.png',
      sizes: '64x64',
      type: 'image/png',
    },
    apple: { url: brandMark.src, sizes: '180x180', type: 'image/png' },
  },
  openGraph: {
    type: 'website',
    siteName: title,
    title,
    description,
    images: [brandSocialImage],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    images: [brandSocialImage],
  },
}

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <AudioProvider>{children}</AudioProvider>
      </body>
    </html>
  )
}
