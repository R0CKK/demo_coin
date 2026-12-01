import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';
import MethodologyPlayground from '../../components/methodology/MethodologyPlayground';

export const metadata = {
  title: 'Model & Math Visualizer — CarbonCoin MRV',
  description:
    'Interactive sandbox exploring CarbonCoin eligibility gates, skewed biological growth curves, AlphaEarth U90% uncertainty calibration, and conservative accounting.'
};

export default function MethodologyPage() {
  return (
    <div className="page-container">
      <Navbar />
      <main id="main-content" className="main-content">
        <MethodologyPlayground />
      </main>
      <Footer />
    </div>
  );
}
