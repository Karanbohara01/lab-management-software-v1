import { cn } from '@/lib/cn';
import { MarketingLayout } from '../components/MarketingLayout';
import { TYPE } from '../components/typography';
import { PRODUCT_NAME } from '../data';
import { useSeo } from '../useSeo';
import { PostGrid } from './PostCard';
import { latestPosts } from './posts';

/** /blog — every article, newest first. */
export function BlogIndexPage() {
  useSeo({
    title: `Blog | ${PRODUCT_NAME}`,
    description: 'Guides and updates for laboratory teams — workflow, sample tracking, results, billing and e-Billing.',
    path: '/blog',
  });

  return (
    <MarketingLayout>
      {/* the navbar is fixed, so the page clears it before its own spacing starts */}
      <div className="mx-auto w-full max-w-page px-4 pb-16 pt-24 sm:px-6 sm:pb-20 sm:pt-32 lg:px-8 lg:pt-40">
        <p className={cn(TYPE.label, 'text-primary')}>Blog</p>
        <h1 className="mt-3 max-w-2xl text-balance text-display-3 text-foreground sm:mt-4">
          Guides and updates for laboratory teams.
        </h1>
        <p className="mt-3 max-w-2xl text-pretty text-lead text-muted sm:mt-5">
          Practical writing on running a modern laboratory — workflow, sample tracking, results, billing and e-Billing.
        </p>
        <div className="mt-8 sm:mt-12">
          <PostGrid posts={latestPosts()} />
        </div>
      </div>
    </MarketingLayout>
  );
}
