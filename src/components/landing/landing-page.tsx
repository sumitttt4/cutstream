import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Download,
  HardDrive,
  Plus,
  Scissors,
  ShieldCheck,
  SlidersHorizontal,
  Video,
} from "lucide-react";
import exportShot from "@/assets/landing/export.jpg";
import recordingShot from "@/assets/landing/recording.jpg";
import reviewShot from "@/assets/landing/review.jpg";
import rulesShot from "@/assets/landing/rules.jpg";
import timelineShot from "@/assets/landing/timeline.jpg";
import { FREE_EXPORTS, FREE_MAX_HEIGHT } from "@/lib/billing/quota";

/*
 * Landing page. Layout language: a framed 1120px column with hairline rails,
 * corner marks and hatched spacer bands; huge tight headlines; the real
 * product (captured screenshots) in a workbench window on a grain field;
 * ruled grids with numbered eyebrows. Colours and type follow CLAUDE.md.
 */

const RAIL = ["Live silence cuts", "Idle-screen detection", "Retake hotkey", "Drag-to-trim", "Filmstrip timeline", "WebCodecs export"];

interface Feature {
  index: string;
  kind: string;
  meta: string;
  title: string;
  body: string;
  keys: string;
  image: StaticImageData;
  alt: string;
  /** cover: fill from the top; bottom: fill anchored to the bottom; contain: natural size, centred. */
  fit: "contain" | "cover" | "bottom";
}

const FEATURES: Feature[] = [
  {
    index: "01",
    kind: "Detection",
    meta: "While you record",
    title: "Cuts happen while you talk.",
    body: "A loudness meter and a screen-change detector run as you record. Pauses become silence cuts, frozen screens become idle cuts, and the strip fills in live.",
    keys: "X cut last 5 s · M manual cut · Esc stop",
    image: recordingShot,
    alt: "CutStream while recording: the demo screen above the live cut bar, with Cut last 5 s and Manual cut buttons, raw, final and saved times, and a strip of silence, idle and manual cuts.",
    fit: "bottom",
  },
  {
    index: "02",
    kind: "Review",
    meta: "When you stop",
    title: "A timeline that's already trimmed.",
    body: "Stop opens a multitrack timeline with every cut in place: filmstrip, level-meter waveform, zoom down to frames. Drag a cut's edge to trim it, or nudge it by a frame.",
    keys: "E select edge · ⌥←→ nudge · [ ] jump cuts",
    image: timelineShot,
    alt: "The CutStream timeline with Cuts, Take and Audio lanes, coloured cut clips, a filmstrip and a selected trim edge.",
    fit: "cover",
  },
  {
    index: "03",
    kind: "Rules",
    meta: "After the fact",
    title: "Change your mind, not your take.",
    body: "Thresholds, padding and minimum lengths re-cut the whole take instantly from saved signals. Nothing is re-recorded or re-encoded, and every change can be undone.",
    keys: "Auto threshold · Reset · ⌘Z undo",
    image: rulesShot,
    alt: "The rules sidebar with Silence and Idle toggles and sliders for threshold, hysteresis, minimum silence, minimum sound and padding.",
    fit: "contain",
  },
  {
    index: "04",
    kind: "Export",
    meta: "In your browser",
    title: "Export only what you kept.",
    body: "WebCodecs renders just the kept spans to MP4, with audio trimmed to the sample at every seam. Grab the edit list as JSON, or the untouched raw take.",
    keys: "MP4 · WebM · EDL JSON · raw take",
    image: exportShot,
    alt: "The export panel after rendering: duration, file size, WebCodecs, a Download MP4 button and EDL buttons.",
    fit: "contain",
  },
];

const STEPS = [
  {
    icon: Video,
    index: "01 / Record",
    title: "Hit record and just talk.",
    body: "Share a screen or window. Silence and frozen screens are marked as you go; X drops a fumbled take.",
  },
  {
    icon: Scissors,
    index: "02 / Review",
    title: "Stop on a finished cut.",
    body: "Skip-cut preview plays the edit as it will ship. Restore anything with a click, trim edges to the frame.",
  },
  {
    icon: Download,
    index: "03 / Export",
    title: "Export the version you kept.",
    body: "Render the trimmed video locally, at full speed, without uploading a single frame.",
  },
];

const STORAGE = [
  { name: "chunks/000001.webm", note: "Raw take, written every second" },
  { name: "audio-envelope.f32", note: "Loudness, every 50 ms" },
  { name: "motion-envelope.f32", note: "Screen change, every 250 ms" },
  { name: "manifest.json", note: "Cuts, trims and rules" },
];

const FAQ = [
  {
    q: "Does anything get uploaded?",
    a: "No. Capture, detection, editing and export all run in your browser, and your takes are stored in the browser's private file system. An account only exists to count exports.",
  },
  {
    q: "Which browsers does it work in?",
    a: "It's built and tested for Chromium browsers (Chrome, Edge, Brave, Arc), which have the WebCodecs and file-system APIs it uses. Other browsers fall back to slower real-time export where they can.",
  },
  {
    q: "What do I get for free?",
    a: `Recording, live cutting, the full review timeline and EDL downloads, with no account. Sign in to export: your first ${FREE_EXPORTS} trimmed videos are free, at up to ${FREE_MAX_HEIGHT}p.`,
  },
  {
    q: "Is Pro a subscription?",
    a: "No. Pro is a single payment for unlimited exports at full resolution. There is nothing to cancel.",
  },
  {
    q: "What happens if my tab crashes mid-take?",
    a: "The take is written to disk every second. Reopen CutStream and the recovery banner brings it back with its cuts.",
  },
  {
    q: "Can I undo a cut?",
    a: "Always. Cuts never touch the recording; they're an edit list on top of it. Restore, re-cut, trim or reset any of them, with full undo and redo.",
  },
];

export function LandingPage() {
  return (
    // overflow-x: clip (not hidden) contains the corner marks at phone widths without breaking the sticky nav.
    <div className="min-h-dvh overflow-x-clip bg-canvas text-ink">
      <Nav />
      <main className="landing-frame">
        <Hero />
        <Workbench />
        <FeatureRail />
        <div className="landing-hatch" aria-hidden />
        <Features />
        <div className="landing-hatch" aria-hidden />
        <HowItWorks />
        <div className="landing-hatch" aria-hidden />
        <LocalFirst />
        <div className="landing-hatch" aria-hidden />
        <Faq />
        <div className="landing-hatch" aria-hidden />
        <ClosingCta />
        <Footer />
      </main>
    </div>
  );
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="CutStream home">
      <span className="h-3 w-3 rounded-[4px] bg-accent shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]" aria-hidden />
      <span className="text-[15px] font-bold tracking-[-0.02em]">CutStream</span>
    </Link>
  );
}

function Nav() {
  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-canvas/80 backdrop-blur-md">
      <div className="landing-frame flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-7 text-sm text-muted md:flex">
          <a className="studio-link" href="#features">
            Features
          </a>
          <a className="studio-link" href="#how">
            How it works
          </a>
          <Link className="studio-link" href="/pricing">
            Pricing
          </Link>
          <a className="studio-link" href="#faq">
            FAQ
          </a>
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/pricing" className="studio-button studio-button-secondary hidden sm:inline-flex">
            Pricing
          </Link>
          <Link href="/studio" className="studio-button studio-button-primary">
            Open studio
            <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="studio-enter flex flex-col items-center gap-7 px-4 pb-16 pt-16 text-center sm:px-6 sm:pt-20">
      <span
        className="grid h-14 w-14 place-items-center rounded-[16px] border border-white/15 shadow-[0_10px_40px_rgba(79,107,255,0.45),inset_0_1px_0_rgba(255,255,255,0.35)]"
        style={{ background: "linear-gradient(140deg, #6b84ff 0%, #8b5cf6 55%, #ffc43d 130%)" }}
        aria-hidden
      >
        <AudioLines size={26} className="text-white" />
      </span>
      <h1 className="max-w-4xl text-balance text-[2.6rem] font-semibold leading-[1.02] tracking-[-0.045em] sm:text-6xl lg:text-[4.25rem]">
        Record once.
        <br />
        <span
          className="bg-clip-text text-transparent"
          style={{ backgroundImage: "linear-gradient(90deg, #7d93ff 0%, #a78bfa 55%, #ffc43d 100%)" }}
        >
          Ship it already cut.
        </span>
      </h1>
      <p className="max-w-[38rem] text-pretty text-base leading-7 text-muted sm:text-lg">
        CutStream removes silence, frozen screens and fumbled takes while you record. Hit stop and your timeline is
        already trimmed, all in your browser.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <Link href="/studio" className="studio-button studio-button-primary h-11 px-5">
          Try the live demo
          <ArrowRight size={15} aria-hidden />
        </Link>
        <Link href="/pricing" className="studio-button studio-button-secondary h-11 px-5">
          See pricing
          <ArrowUpRight size={15} aria-hidden />
        </Link>
        <a href="#how" className="studio-button studio-button-secondary h-11 px-5">
          How it works
        </a>
      </div>
      <p className="flex items-center gap-2 text-xs text-muted">
        <ShieldCheck size={14} className="text-teal" aria-hidden />
        Runs in your browser · Nothing uploaded · {FREE_EXPORTS} free exports
      </p>
    </section>
  );
}

function Workbench() {
  return (
    <section className="landing-corners landing-grain border-t border-hairline px-3 py-8 sm:px-8 sm:py-12" aria-label="Product">
      <figure className="overflow-hidden rounded-panel border border-white/12 bg-black shadow-[0_40px_120px_rgba(0,0,0,0.7)]">
        <div className="flex items-center justify-between gap-3 border-b border-hairline bg-surface px-3.5 py-2.5">
          <div className="flex items-center gap-1.5" aria-hidden>
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          </div>
          <p className="studio-eyebrow">CutStream / Review</p>
          <span className="w-12" aria-hidden />
        </div>
        <Image
          src={reviewShot}
          alt="The CutStream review screen: a demo recording with Play, Auto-Cut and Raw controls, a colourful multitrack timeline of cuts, and the rules sidebar."
          sizes="(min-width: 1120px) 1056px, 100vw"
          placeholder="blur"
          priority
          className="block h-auto w-full"
        />
        <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline bg-surface px-3.5 py-2.5 text-xs text-muted">
          <span>Real screenshot of the studio after a demo take.</span>
          <span className="font-num tabular-nums">
            <span className="text-ink">24.0 s</span> recorded → <span className="text-amber">6.8 s</span> kept
          </span>
        </figcaption>
      </figure>
    </section>
  );
}

function FeatureRail() {
  return (
    <section className="grid grid-cols-2 border-t border-hairline sm:grid-cols-3 lg:grid-cols-7" aria-label="Highlights">
      <a
        href="#features"
        className="col-span-2 flex items-center justify-between gap-3 border-b border-hairline px-5 py-6 text-sm sm:col-span-3 lg:col-span-1 lg:border-b-0 lg:border-r"
      >
        <span className="leading-5 text-muted">
          Built for
          <br />
          <span className="text-ink">screen recordings</span>
        </span>
        <ArrowRight size={15} className="shrink-0 text-muted" aria-hidden />
      </a>
      {RAIL.map((item, index) => (
        <p
          key={item}
          className={`grid place-items-center border-hairline px-3 py-6 text-center text-sm font-semibold ${
            index % 2 === 0 ? "border-r" : "sm:border-r"
          } ${index < 4 ? "border-b lg:border-b-0" : "border-b sm:border-b-0"} ${index === RAIL.length - 1 ? "lg:border-r-0" : "lg:border-r"}`}
        >
          {item}
        </p>
      ))}
    </section>
  );
}

function SectionHeading({ id, title, body }: { id: string; title: string; body: string }) {
  return (
    <div className="px-5 pb-12 pt-16 sm:px-16 sm:pb-14 sm:pt-24">
      <h2 id={id} className="max-w-3xl scroll-mt-24 text-balance text-4xl font-medium leading-[1.04] tracking-[-0.04em] sm:text-[3.15rem]">
        {title}
      </h2>
      <p className="mt-5 max-w-xl text-pretty leading-7 text-muted">{body}</p>
    </div>
  );
}

function Features() {
  return (
    <section className="landing-corners" aria-labelledby="features">
      <SectionHeading
        id="features"
        title="Less dead air. More done."
        body="Every recording tool makes you cut afterwards. CutStream does it while you record, then hands you a timeline built for the last few touches."
      />
      <div className="grid border-t border-hairline md:grid-cols-2">
        {FEATURES.map((feature, index) => (
          <article
            key={feature.index}
            className={`landing-card flex flex-col gap-5 border-hairline p-5 sm:p-6 ${index % 2 === 0 ? "md:border-r" : ""} ${
              index < FEATURES.length - 1 ? "border-b" : ""
            } ${index === FEATURES.length - 2 ? "md:border-b-0" : ""}`}
          >
            <div className="studio-eyebrow flex items-center justify-between gap-3">
              <span>
                {feature.index} / {feature.kind}
              </span>
              <span>{feature.meta}</span>
            </div>
            <div className="relative aspect-[16/10] overflow-hidden rounded-[10px] border border-hairline bg-black">
              <Image
                src={feature.image}
                alt={feature.alt}
                fill
                sizes="(min-width: 768px) 520px, 100vw"
                placeholder="blur"
                className={
                  feature.fit === "cover"
                    ? "object-cover object-top"
                    : feature.fit === "bottom"
                      ? "object-cover object-bottom"
                      : "object-contain p-5"
                }
              />
            </div>
            <div className="flex flex-col gap-2">
              <h3 className="text-xl font-semibold tracking-[-0.02em]">{feature.title}</h3>
              <p className="text-pretty text-sm leading-6 text-muted">{feature.body}</p>
            </div>
            <div className="mt-auto flex items-center justify-between gap-3 border-t border-hairline pt-4 text-xs">
              <span className="font-num text-muted">{feature.keys}</span>
              <Link href="/studio" className="studio-link flex shrink-0 items-center gap-1.5 font-semibold text-ink">
                Try it
                <ArrowRight size={13} aria-hidden />
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section className="landing-corners" aria-labelledby="how">
      <div className="scroll-mt-20 px-5 pb-12 pt-16 sm:px-16 sm:pb-14 sm:pt-24">
        <h2 id="how" className="max-w-3xl scroll-mt-24 text-balance text-4xl font-medium leading-[1.04] tracking-[-0.04em] sm:text-[3.15rem]">
          From raw take
          <br />
          to ready in three steps.
        </h2>
        <p className="mt-5 max-w-xl text-pretty leading-7 text-muted">
          No upload queue, no render farm, no editing session afterwards.
        </p>
      </div>
      <ol className="grid border-t border-hairline md:grid-cols-3">
        {STEPS.map((step, index) => {
          const Icon = step.icon;
          return (
            <li
              key={step.index}
              className={`flex flex-col gap-4 border-hairline p-6 sm:p-8 ${index < STEPS.length - 1 ? "border-b md:border-b-0 md:border-r" : ""}`}
            >
              <Icon size={22} className={index === 0 ? "text-rec" : index === 1 ? "text-amber" : "text-teal"} aria-hidden />
              <p className="studio-eyebrow">{step.index}</p>
              <h3 className="text-xl font-semibold tracking-[-0.02em]">{step.title}</h3>
              <p className="text-pretty text-sm leading-6 text-muted">{step.body}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function LocalFirst() {
  return (
    <section className="landing-corners grid gap-10 bg-surface px-5 py-16 sm:px-16 sm:py-20 lg:grid-cols-[1fr_1.05fr] lg:items-center" aria-labelledby="local-title">
      <div className="flex flex-col gap-5">
        <p className="studio-eyebrow">Local-first by design</p>
        <h2 id="local-title" className="text-balance text-4xl font-medium leading-[1.04] tracking-[-0.04em] sm:text-[3.15rem]">
          Your recordings never leave your browser.
        </h2>
        <p className="max-w-md text-pretty leading-7 text-muted">
          Takes are written to the browser&apos;s private file system as you record, so a crash or reload loses at most
          a second. Cuts are an edit list on top: the recording itself is never modified.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/studio" className="studio-button studio-button-secondary">
            Open the studio
            <ArrowUpRight size={15} aria-hidden />
          </Link>
          <a href="#faq" className="studio-button studio-button-secondary">
            Read the FAQ
          </a>
        </div>
      </div>
      <div className="overflow-hidden rounded-panel border border-control-line bg-black">
        <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-3">
          <p className="flex items-center gap-2 font-mono text-xs text-muted">
            <HardDrive size={13} aria-hidden />
            cutstream-sessions / your-take
          </p>
          <span className="studio-eyebrow text-teal">OPFS</span>
        </div>
        <ul className="divide-y divide-hairline">
          {STORAGE.map((file) => (
            <li key={file.name} className="flex items-center justify-between gap-4 px-4 py-3 text-xs">
              <span className="font-mono text-ink">{file.name}</span>
              <span className="text-right text-muted">{file.note}</span>
            </li>
          ))}
        </ul>
        <p className="flex items-center gap-2 border-t border-hairline bg-surface px-4 py-2.5 text-xs text-muted">
          <ShieldCheck size={13} className="text-teal" aria-hidden />
          Stays on this device. Recoverable after a crash.
        </p>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="landing-corners grid gap-8 lg:grid-cols-[0.85fr_1.15fr]" aria-labelledby="faq">
      <div className="px-5 pt-16 sm:px-16 sm:pt-24 lg:pb-24">
        <h2 id="faq" className="scroll-mt-24 text-balance text-4xl font-medium leading-[1.04] tracking-[-0.04em] sm:text-[3.15rem]">
          Questions before you hit record.
        </h2>
        <p className="mt-5 max-w-sm text-pretty leading-7 text-muted">
          About privacy, browsers, and what Free and Pro include.{" "}
          <Link href="/pricing" className="text-ink underline decoration-white/30 underline-offset-4">
            Compare plans
          </Link>
          .
        </p>
      </div>
      <div className="border-t border-hairline pb-10 lg:mt-24 lg:pb-24">
        {FAQ.map((item) => (
          <details key={item.q} className="landing-faq border-b border-hairline">
            <summary className="flex items-center justify-between gap-4 px-5 py-5 text-[15px] font-medium sm:px-10">
              {item.q}
              <Plus size={16} className="landing-faq-icon shrink-0 text-muted" aria-hidden />
            </summary>
            <p className="max-w-xl px-5 pb-6 text-pretty text-sm leading-6 text-muted sm:px-10">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function ClosingCta() {
  return (
    <section className="landing-corners landing-grain flex flex-col items-start gap-8 px-5 py-20 sm:px-16 sm:py-28" aria-labelledby="cta-title">
      <p className="studio-eyebrow text-white/70">Less editing. More shipping.</p>
      <h2 id="cta-title" className="max-w-4xl text-balance text-5xl font-semibold leading-[0.98] tracking-[-0.05em] sm:text-7xl">
        Your next take is already edited.
      </h2>
      <div className="flex flex-wrap gap-2.5">
        <Link href="/studio" className="studio-button h-11 bg-white px-5 text-black">
          Open the studio
          <ArrowRight size={15} aria-hidden />
        </Link>
        <Link href="/pricing" className="studio-button h-11 border-white/25 bg-white/5 px-5 text-white">
          <SlidersHorizontal size={15} aria-hidden />
          Free vs Pro
        </Link>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="landing-corners overflow-hidden border-t border-hairline">
      <div className="grid gap-10 px-5 py-12 sm:grid-cols-[1.4fr_1fr_1fr] sm:px-16">
        <div className="flex flex-col gap-3">
          <Logo />
          <p className="max-w-xs text-sm leading-6 text-muted">
            The screen recorder that cuts dead air while you record.
          </p>
        </div>
        <FooterColumn
          title="Product"
          links={[
            { label: "Studio", href: "/studio" },
            { label: "Pricing", href: "/pricing" },
          ]}
        />
        <FooterColumn
          title="Learn"
          links={[
            { label: "How it works", href: "#how" },
            { label: "FAQ", href: "#faq" },
          ]}
        />
      </div>
      <p className="landing-wordmark px-3 pb-2 text-center" aria-hidden>
        CutStream
      </p>
    </footer>
  );
}

function FooterColumn({ title, links }: { title: string; links: Array<{ label: string; href: string }> }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="studio-eyebrow">{title}</p>
      {links.map((link) =>
        link.href.startsWith("#") ? (
          <a key={link.label} href={link.href} className="studio-link text-sm">
            {link.label}
          </a>
        ) : (
          <Link key={link.label} href={link.href} className="studio-link text-sm">
            {link.label}
          </Link>
        ),
      )}
    </div>
  );
}
