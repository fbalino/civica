import { formatPublicDate } from "@/lib/i18n/presentation";
import type { Metadata } from "next";
import Link from "next/link";
import { AnalyticsPreference } from "@/components/analytics/AnalyticsPreference";
import { Disclosure } from "@/components/editorial/Disclosure";
import { DataTable } from "@/components/editorial/DataTable";
import { MethodologyLayout } from "@/components/editorial/MethodologyLayout";
import type { ReaderSidebarItem } from "@/components/editorial/ReaderSidebar";
import { SectionHeader } from "@/components/editorial/SectionHeader";
import { withOg } from "@/lib/og";
import {
  PRIVACY_DATA_FLOWS,
  PRIVACY_DATA_HANDLING_EFFECTIVE_ON,
  PRIVACY_DATA_HANDLING_VERSION,
  PUBLIC_PRIVACY_DATA_FLOWS,
} from "@/lib/privacy/data-handling";
import { ADVISORY_APPLICATION_POLICY } from "@/lib/research/advisory-application";
import { Note } from "@/components/editorial/Notice";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How Civica Atlas handles your information — written in plain language for a public reference site with no user accounts, no advertising, and analytics only if you allow it.",
  alternates: { canonical: "https://civicaatlas.org/privacy" },
  openGraph: withOg({
    title: "Privacy Policy · Civica Atlas",
    description:
      "How Civica Atlas handles your information — plain language, no user accounts, no advertising, analytics only if you allow it.",
    url: "https://civicaatlas.org/privacy",
  }),
};

const SIDEBAR_ITEMS: ReaderSidebarItem[] = [
  { id: "no-accounts", label: "No accounts, no ads" },
  { id: "storage", label: "In your browser" },
  { id: "analytics", label: "Analytics & your choice" },
  { id: "messages", label: "What you send us" },
  { id: "ask-civica", label: "Ask Civica" },
  { id: "applications", label: "Board applications" },
  { id: "remote-services", label: "Remote maps & flags" },
  { id: "servers", label: "Hosting & logs" },
  { id: "inventory", label: "Data-flow inventory" },
  { id: "data-licensing", label: "About the data" },
  { id: "contact", label: "Questions" },
];

export default function PrivacyPage() {
  return (
    <MethodologyLayout
      header={{
        title: "Privacy Policy",
        breadcrumbs: [{ label: "Privacy" }],
        description: (
          <>
            Civica Atlas is a public reference site. There are no visitor accounts, no sign-up, and
            no advertising trackers. The one analytics tool the site uses does nothing at all unless you allow it. This page explains,
            in plain language, the small amount of information the site touches and why.
          </>
        ),
      }}
      facts={["Last updated: August 23, 2026"]}
      items={SIDEBAR_ITEMS}
    >
      <Note>
            This is a plain-language summary of how the site works today, not
            formal legal boilerplate. If a specific practice changes, this
            page changes with it.
          </Note>

        <section id="no-accounts" className="editorial-section">
          <SectionHeader
            title="No accounts, no ads"
            dek="Reading Civica Atlas does not require you to identify yourself."
          />

          <ul>
            <li>
              There are no visitor accounts, logins, or profiles. You never
              create one, and we never ask you to.
            </li>
            <li>
              The site runs no advertising networks and no advertising or
              behavioral tracking pixels, and nothing about your reading is
              sold or shared with advertisers.
            </li>
            <li>
              There is one analytics tool, PostHog, and it is off until you
              say otherwise. If you decline, or simply never answer, no
              analytics code is loaded and no request to PostHog is ever made.
              The section below explains exactly what it does when you allow
              it, and how to change your mind.
            </li>
            <li>
              We do not sell or rent personal information. Information sent
              through the contact and advisory-board forms is stored only for
              the purposes described below.
            </li>
          </ul>
        </section>

        <section id="storage" className="editorial-section">
          <SectionHeader
            title="What the site stores in your browser"
            dek="A couple of small preferences live in your own browser, not on our servers."
          />

          <ul>
            <li>
              <strong>Theme preference.</strong>{" "}
              When you switch between light and dark mode, that choice is saved in your browser&rsquo;s
              local storage (under the key <code>theme</code>) so the site
              remembers it on your next visit. It stays on your device.
            </li>
            <li>
              <strong>Ask Civica history.</strong>{" "}
              If you use the in-page Ask Civica assistant, your conversation
              is kept in your browser&rsquo;s local storage so it survives
              page navigation.
              Clearing your browser storage removes it.
            </li>
          </ul>

          <p>
            You can clear both at any time by clearing your browser&rsquo;s
            site data for civicaatlas.org. The site keeps working without
            them; it just forgets your theme choice and prior chat.
          </p>
        </section>

        <section id="analytics" className="editorial-section">
          <SectionHeader
            title="Page counts, only if you allow them"
            dek="Off by default. Declining means the code is never loaded, not merely ignored."
          />

          <p>
            Knowing which countries, methodology pages, and datasets people
            actually open is what tells us where the next round of work
            belongs. To measure that, Civica uses{" "}
            <a href="https://posthog.com" target="_blank" rel="noreferrer">
              PostHog
            </a>
            , a product-analytics service. The first time you visit, a small
            bar asks whether that is alright. Until you answer &ldquo;Allow,&rdquo;
            no analytics script is downloaded, no connection to PostHog is
            opened, and no identifier is created. Declining leaves you in
            exactly that state permanently.
          </p>

          <p>
            Your answer is remembered in your own browser&rsquo;s local storage
            under the key <code>civica.analytics-consent</code>&mdash;not a
            cookie&mdash;so recording your refusal does not itself require the
            thing you refused.
          </p>

          <p>When you do allow it, PostHog receives:</p>
          <ul>
            <li>
              the address of the page you opened and the page that referred
              you;
            </li>
            <li>
              the ordinary connection details every web request exposes: your
              IP address, your browser and operating system, and the rough
              region PostHog derives from that IP;
            </li>
            <li>
              a random identifier, stored in your browser, that lets two page
              views in the same visit be counted as one visit rather than two
              strangers.
            </li>
          </ul>

          <p>
            It does not receive your name, your email, or anything you type,
            because Civica never sends it any of those and has no account to
            attach them to. We deliberately switched off the parts of PostHog
            that would collect more: there is <strong>no session recording</strong>{" "}
            (your screen and keystrokes are never captured), no automatic
            capture of clicks or on-page text, no heatmaps, no surveys, and no
            advertising or cross-site profile. If your browser sends a &ldquo;Do
            Not Track&rdquo; signal, capture stays off even if you allowed it.
          </p>

          <h3>Change your mind</h3>
          <p>
            This control takes effect immediately and applies to this browser.
            Turning analytics off also discards the random identifier described
            above.
          </p>

          <AnalyticsPreference />
        </section>

        <section id="messages" className="editorial-section">
          <SectionHeader
            title="Information you choose to send"
            dek="Four features let you send content on purpose. Here is where it goes."
          />

          <ul>
            <li>
              <strong>Contact form.</strong> If you use the{" "}
              <Link href="/contact">contact form</Link>, the details you type
              there (name, email, subject, and message) are stored in the
              Civica project database so Fernando Baliño can read and respond.
              New messages do not retain your raw IP address. They are not used
              for advertising or sold.
            </li>
            <li>
              <strong>Data issue and correction reports.</strong> If you submit
              the <Link href="/report-data-issue">data issue form</Link> or the{" "}
              <Link href="/civica-index/corrections">corrections form</Link>,
              your report is stored in the project database so Fernando Baliño
              can review it and keep an accountable correction record. Optional
              contact details are never public, and checking the privacy box
              omits the report from the public corrections log.
            </li>
            <li>
              <strong>Advisory-board application.</strong> The{" "}
              <Link href="/about/advisory-board/apply">application form</Link>{" "}
              stores the fields and consent described in the next section.
            </li>
            <li>
              <strong>Ask Civica assistant.</strong> Messages you type into
              the Ask Civica assistant are sent to our AI provider (Anthropic)
              to generate a reply, the same way any AI chat feature works.
              Avoid typing sensitive personal information into it.
            </li>
          </ul>
        </section>

        <section id="ask-civica" className="editorial-section">
          <SectionHeader
            title="A bounded AI assistant, with no server-side chat history"
            dek="It can explain only the current, cited country evidence supplied by Civica."
          />

          <p>
            Ask Civica sends the question you type and a small, source-labelled
            country-evidence bundle to Anthropic&rsquo;s API to generate a reply.
            Civica does not persist Ask Civica questions or replies in its
            application database, and it does not build a server-side
            conversation history. The conversation you see remains in your
            browser&rsquo;s local storage until you clear it or clear site data.
          </p>

          <p>
            To run and monitor the feature safely, Civica records only the
            checked prompt version, model identifier, closed outcome, and a
            bounded evidence count&mdash;never the question, answer, country,
            sources, URLs, raw facts, provider error, or API key. The assistant
            has no web browsing, file, database, account, or secret access.
            It may be incomplete or unavailable; use the country profile and
            its sources to verify important claims.
          </p>

          <p>
            Anthropic&rsquo;s handling of the request depends on the arrangement
            for Civica&rsquo;s API organization. Civica does not claim that
            zero-data retention is enabled. Please avoid entering sensitive
            personal information, and review Anthropic&rsquo;s{" "}
            <a
              href="https://docs.anthropic.com/en/docs/build-with-claude/zero-data-retention"
              target="_blank"
              rel="noreferrer"
            >
              current API data-retention documentation
            </a>{" "}
            for the provider-level boundary.
          </p>
        </section>

        <section id="applications" className="editorial-section">
          <SectionHeader
            title="Advisory-board applications"
            dek="Applications are private recruitment records, not public profiles or evidence of appointment."
          />

          <p><strong>What is collected.</strong> {ADVISORY_APPLICATION_POLICY.collectedFields.join(", ")}.</p>
          <p><strong>Purpose.</strong> {ADVISORY_APPLICATION_POLICY.purpose}</p>
          <p><strong>Access and processors.</strong> {ADVISORY_APPLICATION_POLICY.access}</p>
          <p><strong>Retention.</strong> {ADVISORY_APPLICATION_POLICY.retention}</p>
          <p><strong>Access, correction, and deletion.</strong> {ADVISORY_APPLICATION_POLICY.deletion}</p>
          <p><strong>Security.</strong> {ADVISORY_APPLICATION_POLICY.security}</p>
          <p><strong>IP and abuse prevention.</strong> {ADVISORY_APPLICATION_POLICY.ipUse}</p>
          <p><strong>Receipt and response.</strong> {ADVISORY_APPLICATION_POLICY.response}</p>
          <p className="editorial-page-meta">
            Application notice {ADVISORY_APPLICATION_POLICY.schemaVersion}; effective {formatPublicDate(ADVISORY_APPLICATION_POLICY.effectiveOn, "long")}.
          </p>
        </section>

        <section id="remote-services" className="editorial-section">
          <SectionHeader
            title="Some visual resources come from remote services"
            dek="Those hosts receive the ordinary connection metadata needed to return the requested file or map."
          />

          <p>
            Country flags may load from FlagCDN. The two-dimensional map can
            use OpenFreeMap or a configured PMTiles host. Mapbox loads only if
            it is configured and you explicitly open the optional 3D view.
            Those providers can receive standard connection metadata such as
            your IP address, request headers, requested resource, and time.
            Their own terms govern their logs. Civica does not use these
            requests as behavioral analytics.
          </p>
        </section>

        <section id="servers" className="editorial-section">
          <SectionHeader
            title="Hosting and standard server logs"
            dek="Like any website, the servers that deliver Civica Atlas can see basic request information."
          />

          <p>
            Civica Atlas is served by a hosting provider (Vercel). As with any
            site, the infrastructure that delivers pages can process routine
            technical information such as your IP address and browser type in
            the course of returning a page to you and keeping the service
            running. Civica does not build visitor profiles from this and does
            not use it for advertising.
          </p>

          <p>
            A separate sign-in cookie exists only for internal editorial staff
            who review data corrections. It is never set for ordinary visitors
            reading the site.
          </p>

          <p>
            Civica also keeps a self-hosted, content-free performance ledger
            for 30 days and scrubbed error records for 90 days. Those records
            use route templates, bounded status/timing fields, release IDs, and
            closed error codes. They do not contain raw paths or parameters,
            queries, cookies, IP addresses, user agents, request bodies,
            account identifiers, exception messages, stacks, or chat content.
            Separate short-lived abuse counters use a secret-keyed digest
            rather than the raw request identity and expire with their fixed
            window.
          </p>
        </section>

        <section id="inventory" className="editorial-section">
          <SectionHeader
            title="Data-flow, retention, and access inventory"
            dek="This table states current behavior, including places where a provider controls retention or no automatic deletion period exists."
          />

          <Disclosure summary="Readers and what they send" meta={`${PUBLIC_PRIVACY_DATA_FLOWS.length} flows`}>
            <DataTable
            caption="Reader and voluntary-submission data flows"
            narrow="stack"
            rows={PUBLIC_PRIVACY_DATA_FLOWS}
            rowKey={(flow) => flow.id}
            columns={[
              { id: "flow", label: "Flow", cell: (flow) => flow.label },
              { id: "data-and-purpose", label: "Data and purpose", cell: (flow) => (<>{flow.data} {flow.purpose}</>) },
              { id: "destination-and-access", label: "Destination and access", cell: (flow) => (<>{flow.destinations} {flow.access}</>) },
              { id: "retention-and-deletion", label: "Retention and deletion", cell: (flow) => (<>{flow.retention} {flow.deletion}</>) },
            ]}
          />
          </Disclosure>

          <Disclosure
            summary={<h3>Internal operational and reviewer records</h3>}
            meta={`${PRIVACY_DATA_FLOWS.filter((flow) => !flow.publicSummary).length} flows`}
          >
            <DataTable
            caption="Internal operational and reviewer data flows"
            narrow="stack"
            rows={PRIVACY_DATA_FLOWS.filter((flow) => !flow.publicSummary)}
            rowKey={(flow) => flow.id}
            columns={[
              { id: "flow", label: "Flow", cell: (flow) => flow.label },
              { id: "purpose-and-safeguards", label: "Purpose and safeguards", cell: (flow) => (<>{flow.purpose} {flow.safeguards}</>) },
              { id: "retention-and-deletion", label: "Retention and deletion", cell: (flow) => (<>{flow.retention} {flow.deletion}</>) },
            ]}
          />
          </Disclosure>

          <p className="editorial-page-meta">
            Inventory {PRIVACY_DATA_HANDLING_VERSION}; effective{" "}
            {formatPublicDate(PRIVACY_DATA_HANDLING_EFFECTIVE_ON, "long")}. Infrastructure and external
            service providers currently named by the registry are Vercel,
            Neon, PostHog (only when you allow analytics), Anthropic, Google
            for optional owner sign-in, FlagCDN, OpenFreeMap, a configured
            PMTiles host, and Mapbox.
          </p>
        </section>

        <section id="data-licensing" className="editorial-section">
          <SectionHeader
            title="Country data is public reference data"
            dek="The facts on Civica Atlas are about governments, not about you."
          />

          <p>
            The government structures, constitutions, elections, and index
            scores on this site come from public and licensed sources, not
            from tracking visitors. For how that data may be reused and cited,
            see <Link href="/licensing">Licensing</Link>.
          </p>
        </section>

        <section id="contact" className="editorial-section">
          <SectionHeader
            title="Reaching us about privacy"
            dek="If anything here is unclear, ask."
          />

          <p>
            Send privacy questions through the{" "}
            <Link href="/contact">contact page</Link>. If this policy changes,
            the &ldquo;last updated&rdquo; date at the top of the page changes
            with it.
          </p>
        </section>

        <footer className="editorial-footer-nav">
          <Link href="/terms">Terms of Use</Link>
          <Link href="/licensing">Licensing</Link>
          <Link href="/contact">Contact</Link>
        </footer>
      </MethodologyLayout>
  );
}
