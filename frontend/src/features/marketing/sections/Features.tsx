import { Section, SectionHeading } from '../components/primitives';
import { Reveal } from '../components/Reveal';
import { FeatureMarquee } from '../components/FeatureMarquee';

/** The heading keeps the page's content width; the cards run edge to edge beneath it. */
export function Features() {
  return (
    <Section id="features" container={false} className="border-b border-border/60 bg-[#F7FAFC]">
      <div className="mx-auto w-full max-w-page px-4 sm:px-6 lg:px-8">
        <Reveal>
          <SectionHeading
            eyebrow="Capabilities"
            title="Everything a hospital & laboratory runs on, in one place."
            lead="From OPD tokens and pathology samples to radiology scans, IPD beds, pharmacy POS, and IRD e-billing — every module connects to the next."
          />
        </Reveal>
      </div>

      <Reveal delay={80}>
        <div className="mt-8">
          <FeatureMarquee />
        </div>
      </Reveal>
    </Section>
  );
}
