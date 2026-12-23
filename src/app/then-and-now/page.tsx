import { Metadata } from 'next';
import { TopAppBar, BottomNavBar } from '@/components/layout/Navigation';
import { ThenAndNowClient } from './ThenAndNowClient';

const TITLE = 'Then & Now | Vinyl Pulse';
const DESCRIPTION = 'How your taste moved through the decades, which records travelled furthest through time, and what has a birthday to celebrate.';
const SHARE_IMAGE = '/api/og?type=then-and-now&title=Then+%26+Now&description=How+your+collection+moves+through+time.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: 'https://vinyl-pulse.app/then-and-now',
    images: [{ url: SHARE_IMAGE, width: 1200, height: 630 }],
  },
  twitter: {
    title: TITLE,
    description: DESCRIPTION,
    images: [SHARE_IMAGE],
  },
};

export default function ThenAndNowPage() {
  return (
    <>
      <TopAppBar />
      <ThenAndNowClient />
      <BottomNavBar />
    </>
  );
}
