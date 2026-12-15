import Header from '../../components/Header';
import Footer from '../../components/Footer';

export default function SiteLayout({ children }) {
  return (
    <>
      <Header />
      <div className="site-main">{children}</div>
      <Footer />
    </>
  );
}
