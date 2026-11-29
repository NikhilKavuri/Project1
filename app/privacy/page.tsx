import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export const metadata = {
  title: 'Privacy Policy — ClipSpill',
  description: 'How ClipSpill handles YouTube, Instagram, and creator account data.'
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#f1f3f6] px-4 py-8 text-[#141518] sm:px-6">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/"
          className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-slate-900/10 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#141518] shadow-sm transition hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to home
        </Link>

        <article className="rounded-3xl border border-slate-900/[0.08] bg-white p-6 shadow-sm sm:p-10">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#e85334]">
            ClipSpill Legal
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
            Privacy Policy
          </h1>
          <p className="mt-1 text-xs text-[#646975]">
            Last updated: November 29, 2026
          </p>

          <div className="mt-6 space-y-5 text-sm leading-relaxed text-[#4b5563]">
            <section>
              <h2 className="text-base font-semibold text-[#141518]">1. Information We Collect</h2>
              <p className="mt-1.5">
                When you use ClipSpill, we collect your account email, creator channel preferences (such as your YouTube handle, competitor handles, and city/country), and—when you choose to connect your Instagram account—your Instagram username, user ID, and an access token used solely to read your Reels and their viewer comments.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-[#141518]">2. How We Use Your Data</h2>
              <p className="mt-1.5">
                We use your connected YouTube and Instagram data strictly to surface unanswered viewer questions, group recurring topics, and generate short-form video scripts and draft replies for your own content workflow. We do not sell, rent, or share your personal data or tokens with third-party advertisers.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-[#141518]">3. Third-Party Services</h2>
              <p className="mt-1.5">
                ClipSpill connects with YouTube Data APIs, Meta / Instagram Graph APIs, Supabase authentication, and AI processing services solely to deliver the features you request.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-[#141518]">4. Data Retention &amp; Deletion</h2>
              <p className="mt-1.5">
                You can disconnect your Instagram account at any time from your ClipSpill Dashboard, which immediately removes your stored Instagram access token from your active account state. To request full deletion of your account data, contact us at the support email listed in your account settings.
              </p>
            </section>
          </div>
        </article>
      </div>
    </main>
  );
}
