import Portal from '../portal';

export const metadata = { title:'Client portal | AXIOM//ONE', manifest:'/client/manifest.webmanifest', icons:{apple:'/client/icon-180.png'}, appleWebApp:{capable:true,title:'AXIOM ONE'} };
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };
export default function ClientPage() {
  return <Portal mode="client"/>;
}
