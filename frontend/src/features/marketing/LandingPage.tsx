import { MarketingLayout } from './components/MarketingLayout';
import { useSeo } from './useSeo';
import { Hero } from './sections/Hero';
import { TrustStrip } from './sections/TrustStrip';
import { Problem } from './sections/Problem';
import { Workflow } from './sections/Workflow';
import { Features } from './sections/Features';
import { HospitalSuiteShowcase } from './sections/HospitalSuiteShowcase';
import { IntegrationsShowcase } from './sections/IntegrationsShowcase';
import { Roles } from './sections/Roles';
import { Pricing } from './sections/Pricing';
import { About } from './sections/About';
import { Blogs } from './sections/Blogs';
import { Faq } from './sections/Faq';
import { FinalCta } from './sections/FinalCta';

export function LandingPage() {
  useSeo();

  return (
    <MarketingLayout photoBackdrop>
      <Hero />
      <TrustStrip />
      <Features />
      <Problem />
      <HospitalSuiteShowcase />
      <Workflow />
      <IntegrationsShowcase />
      <Roles />
      <Pricing />
      <About />
      <Blogs />
      <Faq />
      <FinalCta />
    </MarketingLayout>
  );
}
