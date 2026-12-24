import { ArrowRight } from 'lucide-react';
import { LinkButton, Section, SectionHeading } from '../components/primitives';
import { Reveal } from '../components/Reveal';
import { PostGrid } from '../blog/PostCard';
import { latestPosts } from '../blog/posts';

/** The three newest posts, with a way into the full list. */
export function Blogs() {
  return (
    <Section id="blogs" className="border-b border-border/60 bg-[#F7FAFC]">
      <Reveal>
        <SectionHeading
          eyebrow="Blog"
          title="Guides and updates for laboratory teams."
          lead="Practical writing on running a modern laboratory — workflow, sample tracking, results, billing and e-Billing."
        />
      </Reveal>

      <Reveal delay={60}>
        <div className="mt-7 sm:mt-10">
          <PostGrid posts={latestPosts(3)} mobileCarousel />
        </div>
        <div className="mt-6 flex justify-center sm:mt-8">
          <LinkButton to="/blog" variant="secondary" size="lg" className="w-full rounded-2xl sm:w-auto sm:rounded-lg">
            View all articles
            <ArrowRight className="h-4 w-4" aria-hidden />
          </LinkButton>
        </div>
      </Reveal>
    </Section>
  );
}
