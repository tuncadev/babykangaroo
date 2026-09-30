import InfoPage, { infoMetadata } from '@/components/pages/InfoPage';
export const metadata = infoMetadata('about');
export default function Page() { return <InfoPage slug="about" />; }
