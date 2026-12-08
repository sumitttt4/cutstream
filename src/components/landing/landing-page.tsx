import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { Check, Download, HardDrive, Minus, Plus, Scissors, ShieldCheck, Video } from "lucide-react";
import exportShot from "@/assets/landing/export.jpg";
import framedShot from "@/assets/landing/framed-export.jpg";
import recordingShot from "@/assets/landing/recording.jpg";
import reviewShot from "@/assets/landing/review.jpg";
import { JsonLd } from "@/components/json-ld";
import { WaveformShader } from "@/components/landing/waveform-shader";
import { EXTENSION_URL, REFUND_DAYS, SOURCE_URL } from "@/lib/site";
import { PRO_PRICE_LABEL, PRO_REGULAR_PRICE_LABEL } from "@/lib/licence/client";
import { FREE_INCLUDES, PRICING_FAQ, PRO_INCLUDES } from "@/lib/licence/offer";
import { faqPage, howTo, organization, softwareApplication, webSite } from "@/lib/seo/structured-data";
import { LEGAL_LINKS } from "@/components/legal-page";
import { buttonLinkProps } from "@/components/ui/button";
import { LogoMark } from "@/components/logo";

/*
 * Landing page. Layout language: a framed 1120px column with hairline rails,
 * corner marks and hatched spacer bands; huge tight headlines; the real
 * product (captured screenshots) in a workbench window on a grain field;
 * ruled grids. One signature motion: the hero's living-waveform shader.
 * Colours and type follow CLAUDE.md (no violet on marketing pages).
 */

const RAIL = [
  "Live silence cuts",
  "Idle-screen trims",
  "X retake hotkey",
  "Click auto-zoom",
  "Studio backdrops",
  "Local MP4 export",
];

interface Feature {
  meta: string;
  title: string;
  body: string;
  /** Shortcuts or formats, shown as chips: [key, what it does]. */
  keys: Array<[string, string]>;
  image: StaticImageData;
  alt: string;
  /** cover: fill from the top; bottom: fill anchored to the bottom; contain: natural size, centred. */
  fit: "contain" | "cover" | "bottom";
}

const FEATURES: Feature[] = [
  {
    meta: "Real-time auto-cut",
    title: "Dead air is gone before you hit stop.",
    body: "A loudness meter and a screen-change detector run while you record. Pauses become silence cuts and frozen screens become idle cuts, while typing and clicking in silence are kept. Fumbled a line? Press X.",
    keys: [
      ["X", "retake, -5 s"],
      ["M", "manual cut"],
      ["Esc", "stop"],
    ],
    image: recordingShot,
    alt: "CutStream while recording: the demo screen above the live cut bar, with Pause, Cut last 5 s and Manual cut buttons, raw, final and saved times, and a strip of silence, idle and manual cuts.",
    fit: "bottom",
  },
  {
    meta: "Click zoom and smooth cursor",
    title: "The camera follows your clicks.",
    body: "With the Chrome extension, every click and burst of typing in the recorded tab becomes a smooth zoom, and the cursor glides on a spring instead of jittering. Remove or deepen any zoom in review.",
    keys: [
      ["Click", "zoom in"],
      ["⌘ K", "shortcut overlay"],
    ],
    image: reviewShot,
    alt: "The CutStream review screen with the take zoomed in on the code being typed, framed on a dithered ocean background.",
    fit: "cover",
  },
  {
    meta: "Backdrops, frames and formats",
    title: "Launch-ready framing in one click.",
    body: "Put the take on a studio backdrop with padding, rounded corners, a soft shadow and an optional macOS-style window frame. Switch between 16:9, 9:16 and 1:1, and tilt toward your clicks in 3D with Pro.",
    keys: [
      ["16:9", "X, YouTube"],
      ["9:16", "Reels, Shorts"],
      ["1:1", "feeds"],
    ],
    image: framedShot,
    alt: "A frame of a CutStream export: the recording in a macOS-style window on a dithered ocean backdrop, tilted toward the zoomed-in code, with a caption and the free plan's Made with CutStream pill.",
    fit: "cover",
  },
  {
    meta: "100% local export",
    title: "Your MP4 is made on your computer.",
    body: "WebCodecs renders just the kept spans to MP4 in your browser, with audio trimmed to the sample at every seam. No uploads, no render queue, no cloud bill.",
    keys: [
      ["MP4", "video"],
      ["GIF", "docs, chat"],
      ["EDL", "edit list"],
    ],
    image: exportShot,
    alt: "The export panel after rendering: the Export trimmed video button, GIF settings, duration, file size, WebCodecs, a Download MP4 button and EDL buttons.",
    fit: "contain",
  },
];

/** Competitors as their public listings describe them (checked 8 December 2026). */
const COMPARE_COLUMNS = [
  { name: "CutStream", price: `${PRO_PRICE_LABEL} once`, highlight: true },
  { name: "Screen Studio", price: "$108/yr, Mac only", highlight: false },
  { name: "ScreenSmooth", price: "$79 once", highlight: false },
  { name: "Screenlet", price: "$29 once", highlight: false },
];

type Cell = true | false | "unlisted" | string;

const COMPARE_ROWS: Array<{ label: string; cells: Cell[] }> = [
  { label: "Price", cells: [`${PRO_PRICE_LABEL} once, free tier`, "$108 a year", "$79 once", "$29 once"] },
  { label: "Windows and Linux", cells: [true, false, true, true] },
  { label: "Auto-cuts dead air while you record", cells: [true, "unlisted", "unlisted", "unlisted"] },
  { label: "Auto-zoom and smooth cursor", cells: [true, true, true, true] },
  { label: "3D tilt", cells: ["Pro", "unlisted", "unlisted", "unlisted"] },
  { label: "Watermark-free 4K MP4", cells: ["Pro", "unlisted", "unlisted", "unlisted"] },
];

const STEPS = [
  {
    icon: Video,
    index: "Step 1",
    title: "Hit record and just talk.",
    body: "Share a tab, window or screen. Silence and frozen screens are cut as you go; X drops a fumbled take, M marks a cut, P pauses.",
  },
  {
    icon: Scissors,
    index: "Step 2",
    title: "Stop on a finished cut.",
    body: "Skip-cut preview plays the edit as it will ship. Restore anything with a click, trim edges to the frame.",
  },
  {
    icon: Download,
    index: "Step 3",
    title: "Frame it and export.",
    body: "Pick a backdrop and a format, then render the MP4 locally, at full speed, without uploading a single frame.",
  },
];

const STORAGE = [
  { name: "chunks/000001.webm", note: "Raw take, written every second" },
  { name: "audio-envelope.f32", note: "Loudness, every 50 ms" },
  { name: "motion-envelope.f32", note: "Screen change, every 250 ms" },
  { name: "manifest.json", note: "Cuts, trims and rules" },
];

export const LANDING_FAQ = [
  ...PRICING_FAQ,
  {
    q: "What's free, exactly?",
    a: "Recording, auto-cut, the X retake hotkey, auto-zoom, captions, backdrops, every format and unlimited 720p exports with a small Made with CutStream pill. Pro removes the pill and adds 1080p and 4K, 3D tilt and your own background images.",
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
      <JsonLd
        data={[
          softwareApplication(undefined, PRO_PRICE_LABEL),
          organization(),
          webSite(),
          howTo("How to record a screen video that is already edited with CutStream", STEPS),
          faqPage(LANDING_FAQ),
        ]}
      />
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
        <Compare />
        <div className="landing-hatch" aria-hidden />
        <Pricing />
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
    <Link href="/" className="-my-1 flex items-center gap-2.5 py-1" aria-label="CutStream home">
      <LogoMark size={22} />
      <span className="text-[15px] font-bold tracking-[-0.02em]">CutStream</span>
    </Link>
  );
}

function Nav() {
  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-canvas/80 backdrop-blur-md">
      <div className="landing-frame flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-3 text-sm text-muted-foreground md:flex">
          <a className="studio-link px-2 py-2.5" href="#features">
            Features
          </a>
          <a className="studio-link px-2 py-2.5" href="#compare">
            Compare
          </a>
          <a className="studio-link px-2 py-2.5" href="#pricing">
            Pricing
          </a>
          <a className="studio-link px-2 py-2.5" href="#faq">
            FAQ
          </a>
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/studio" {...buttonLinkProps("default")}>
            Open studio
          </Link>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative isolate overflow-hidden" aria-labelledby="hero-title">
      {/* The signature: audio ribbons that snip their own silences. */}
      <WaveformShader variant="hero" className="absolute inset-0 -z-20" />
      {/* Soft scrim keeps the headline legible over the ribbons. */}
      <div
        className="absolute inset-0 -z-10"
        style={{
          background: "radial-gradient(70% 55% at 50% 30%, rgba(0,0,0,0.82), rgba(0,0,0,0.35) 60%, transparent 85%)",
        }}
        aria-hidden
      />
      <div className="studio-enter flex min-h-[640px] flex-col items-center gap-7 px-4 pb-64 pt-20 text-center sm:min-h-[760px] sm:px-6 sm:pb-80 sm:pt-24">
        <p className="rounded-full border border-control-line bg-black/50 px-3 py-1 text-xs text-muted-foreground backdrop-blur-sm">
          Chrome extension for Windows, Mac and Linux
        </p>
        <h1
          id="hero-title"
          className="max-w-4xl text-balance text-[2.6rem] font-semibold leading-[1.02] tracking-[-0.045em] sm:text-6xl lg:text-[4.5rem]"
        >
          Turn messy localhost demos into studio launch videos in 1 click.
        </h1>
        <p className="max-w-[38rem] text-pretty text-base leading-7 text-muted-foreground sm:text-lg">
          Auto-zooms on clicks, smooths your cursor, and auto-cuts dead air while you record.{" "}
          <span className="text-ink">{PRO_PRICE_LABEL} once</span>, no $108/yr Mac subscription.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {EXTENSION_URL ? (
            <a
              href={EXTENSION_URL}
              target="_blank"
              rel="noopener"
              {...buttonLinkProps("default", "lg", "h-12 px-6 text-[15px]")}
            >
              Add to Chrome, it&apos;s free
            </a>
          ) : null}
          <Link
            href="/studio"
            {...buttonLinkProps(EXTENSION_URL ? "outline" : "default", "lg", "h-12 px-6 text-[15px]")}
          >
            Try in browser, no install
          </Link>
        </div>
        <p className="text-sm text-muted-foreground">No account. Recordings never leave your browser.</p>
      </div>
    </section>
  );
}

function Workbench() {
  return (
    <section
      className="landing-corners landing-grain border-t border-hairline px-3 py-8 sm:px-8 sm:py-12"
      aria-label="Product"
    >
      <figure className="overflow-hidden rounded-panel border border-white/12 bg-black shadow-[0_40px_120px_rgba(0,0,0,0.7)]">
        <div className="flex items-center justify-between gap-3 border-b border-hairline bg-surface px-3.5 py-2.5">
          <div className="flex items-center gap-1.5" aria-hidden>
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          </div>
          <p className="landing-label">CutStream review</p>
          <span className="w-12" aria-hidden />
        </div>
        <Image
          src={reviewShot}
          alt="The CutStream review screen: the take framed on a dithered ocean background and zoomed in on the typing, with Play, Auto-Cut and Raw controls, a colourful multitrack timeline of cuts, and the export background picker."
          sizes="(min-width: 1120px) 1056px, 100vw"
          placeholder="blur"
          priority
          className="block h-auto w-full"
        />
        <figcaption className="flex flex-col gap-3 border-t border-hairline bg-surface px-3.5 py-3 text-xs text-muted-foreground">
          <BeforeAfter />
          <span>Real screenshot of the studio after a demo take.</span>
        </figcaption>
      </figure>
    </section>
  );
}

function FeatureRail() {
  return (
    <section
      className="grid grid-cols-2 border-t border-hairline sm:grid-cols-3 lg:grid-cols-7"
      aria-label="Highlights"
    >
      <a
        href="#features"
        className="col-span-2 flex items-center gap-3 border-b border-hairline px-5 py-6 text-sm sm:col-span-3 lg:col-span-1 lg:border-b-0 lg:border-r"
      >
        <span className="leading-5 text-muted-foreground">
          Built for
          <br />
          <span className="text-ink">screen recordings</span>
        </span>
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
      <h2
        id={id}
        className="max-w-3xl scroll-mt-24 text-balance text-4xl font-medium leading-[1.04] tracking-[-0.04em] sm:text-[3.15rem]"
      >
        {title}
      </h2>
      <p className="mt-5 max-w-xl text-pretty leading-7 text-muted-foreground">{body}</p>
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
            key={feature.title}
            className={`landing-card flex flex-col gap-5 border-hairline p-5 sm:p-6 ${index % 2 === 0 ? "md:border-r" : ""} ${
              index < FEATURES.length - 1 ? "border-b" : ""
            } ${index === FEATURES.length - 2 ? "md:border-b-0" : ""}`}
          >
            <p className="landing-label">{feature.meta}</p>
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
              <p className="text-pretty text-sm leading-6 text-muted-foreground">{feature.body}</p>
            </div>
            <div className="mt-auto flex items-center justify-between gap-3 border-t border-hairline pt-4">
              <ul className="flex flex-wrap gap-x-3 gap-y-2 text-xs text-muted-foreground">
                {feature.keys.map(([key, label]) => (
                  <li key={key} className="flex items-center gap-1.5">
                    <kbd className="rounded-[5px] border border-control-line bg-surface px-1.5 py-0.5 font-num text-[11px] text-ink">
                      {key}
                    </kbd>
                    {label}
                  </li>
                ))}
              </ul>
              <Link href="/studio" className="studio-link -my-1.5 shrink-0 px-1 py-1.5 text-xs font-semibold">
                Try it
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
        <h2
          id="how"
          className="max-w-3xl scroll-mt-24 text-balance text-4xl font-medium leading-[1.04] tracking-[-0.04em] sm:text-[3.15rem]"
        >
          From raw take
          <br />
          to ready in three steps.
        </h2>
        <p className="mt-5 max-w-xl text-pretty leading-7 text-muted-foreground">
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
              <Icon
                size={22}
                className={index === 0 ? "text-rec" : index === 1 ? "text-amber" : "text-teal"}
                aria-hidden
              />
              <p className="landing-label font-num tabular-nums">{step.index}</p>
              <h3 className="text-xl font-semibold tracking-[-0.02em]">{step.title}</h3>
              <p className="text-pretty text-sm leading-6 text-muted-foreground">{step.body}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The take before and after auto-cut, as two to-scale bars (the screenshot's own demo take). */
const RAW_TAKE: Array<[number, "kept" | "cut"]> = [
  [2.1, "kept"],
  [1.6, "cut"],
  [3.2, "kept"],
  [2.4, "cut"],
  [1.5, "kept"],
  [3.9, "cut"],
  [2.6, "cut"],
  [1.8, "kept"],
  [4.8, "cut"],
];

function BeforeAfter() {
  const total = RAW_TAKE.reduce((sum, [length]) => sum + length, 0);
  const kept = RAW_TAKE.filter(([, kind]) => kind === "kept").reduce((sum, [length]) => sum + length, 0);
  return (
    <div
      className="grid grid-cols-[4.5rem_1fr_3.5rem] items-center gap-x-3 gap-y-2"
      aria-label="Before and after auto-cut"
    >
      <span>Before</span>
      <div className="flex h-2.5 gap-px overflow-hidden rounded-full" aria-hidden>
        {RAW_TAKE.map(([length, kind], index) => (
          <span key={index} className={kind === "kept" ? "bg-primary" : "bg-amber/70"} style={{ flexGrow: length }} />
        ))}
      </div>
      <span className="font-num text-right tabular-nums text-ink">{total.toFixed(1)} s</span>
      <span>After</span>
      <div className="flex h-2.5" aria-hidden>
        <span className="rounded-full bg-primary" style={{ width: `${(kept / total) * 100}%` }} />
      </div>
      <span className="font-num text-right tabular-nums text-amber">{kept.toFixed(1)} s</span>
    </div>
  );
}

function CompareCell({ value }: { value: Cell }) {
  if (value === true)
    return (
      <span className="inline-flex items-center gap-1.5 text-ink">
        <Check size={15} className="text-primary" aria-hidden />
        Yes
      </span>
    );
  if (value === false)
    return (
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <Minus size={15} aria-hidden />
        No
      </span>
    );
  if (value === "unlisted") return <span className="text-muted-foreground">Not listed</span>;
  return <span className="text-ink">{value}</span>;
}

function Compare() {
  return (
    <section className="landing-corners" aria-labelledby="compare">
      <SectionHeading
        id="compare"
        title="Studio polish without the subscription."
        body="The auto-zoom recorders look great. None of them advertise cutting your pauses while you talk, and the best known one is Mac-only and billed yearly."
      />
      <div className="overflow-x-auto border-t border-hairline">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <caption className="sr-only">CutStream compared with Screen Studio, ScreenSmooth and Screenlet</caption>
          <thead>
            <tr className="border-b border-hairline">
              <th scope="col" className="px-5 py-4 font-medium text-muted-foreground sm:px-8">
                <span className="sr-only">Feature</span>
              </th>
              {COMPARE_COLUMNS.map((column) => (
                <th
                  key={column.name}
                  scope="col"
                  className={`px-4 py-4 align-bottom ${column.highlight ? "bg-primary/[0.07]" : ""}`}
                >
                  <span className={`block font-semibold ${column.highlight ? "text-ink" : ""}`}>{column.name}</span>
                  <span className="font-num block text-xs font-normal tabular-nums text-muted-foreground">
                    {column.price}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {COMPARE_ROWS.map((row) => (
              <tr key={row.label} className="border-b border-hairline last:border-b-0">
                <th scope="row" className="px-5 py-3.5 font-medium sm:px-8">
                  {row.label}
                </th>
                {row.cells.map((cell, index) => (
                  <td
                    key={COMPARE_COLUMNS[index].name}
                    className={`px-4 py-3.5 ${COMPARE_COLUMNS[index].highlight ? "bg-primary/[0.07]" : ""}`}
                  >
                    <CompareCell value={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-hairline px-5 py-4 text-xs leading-5 text-muted-foreground sm:px-8">
        From each product&apos;s public listing in December 2026. &ldquo;Not listed&rdquo; means we couldn&apos;t find
        it advertised, not that it&apos;s missing. Names are trademarks of their owners.
      </p>
    </section>
  );
}

function Pricing() {
  const regular = PRO_REGULAR_PRICE_LABEL && PRO_REGULAR_PRICE_LABEL !== PRO_PRICE_LABEL ? PRO_REGULAR_PRICE_LABEL : "";
  return (
    <section className="landing-corners" aria-labelledby="pricing">
      <SectionHeading
        id="pricing"
        title="Free to record. Pay once to polish."
        body="Every take, auto-cut and zoom is free. Pro is a one-time licence key, with no account and no subscription."
      />
      <div className="grid border-t border-hairline md:grid-cols-2">
        <article className="flex flex-col gap-5 border-b border-hairline p-6 sm:p-8 md:border-b-0 md:border-r">
          <div className="flex flex-col gap-1">
            <h3 className="text-lg font-semibold">Free</h3>
            <p className="font-num text-4xl font-semibold tabular-nums">$0</p>
            <p className="text-sm text-muted-foreground">Unlimited recordings. No account.</p>
          </div>
          <PlanList items={FREE_INCLUDES} />
          <Link href="/studio" {...buttonLinkProps("outline", "lg", "mt-auto w-full")}>
            Start recording
          </Link>
        </article>
        <article className="flex flex-col gap-5 bg-primary/[0.05] p-6 sm:p-8">
          <div className="flex flex-col gap-1">
            <h3 className="text-lg font-semibold">Lifetime Pro</h3>
            <p className="flex items-baseline gap-2.5 font-num text-4xl font-semibold tabular-nums">
              {PRO_PRICE_LABEL}
              {regular ? (
                <span className="text-xl font-medium text-muted-foreground line-through">{regular}</span>
              ) : null}
            </p>
            <p className="text-sm text-muted-foreground">
              {regular ? "Early-bird price for the first 50 buyers. " : ""}One payment, {REFUND_DAYS}-day refund.
            </p>
          </div>
          <PlanList items={PRO_INCLUDES} accent />
          <Link href="/pricing" {...buttonLinkProps("default", "lg", "mt-auto w-full")}>
            Get Pro for {PRO_PRICE_LABEL}
          </Link>
        </article>
      </div>
    </section>
  );
}

function PlanList({ items, accent = false }: { items: string[]; accent?: boolean }) {
  return (
    <ul className="flex flex-col gap-2.5 text-sm">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2.5">
          <Check
            size={15}
            className={`mt-0.5 shrink-0 ${accent ? "text-primary" : "text-muted-foreground"}`}
            aria-hidden
          />
          {item}
        </li>
      ))}
    </ul>
  );
}

function LocalFirst() {
  return (
    <section
      className="landing-corners grid gap-10 bg-surface px-5 py-16 sm:px-16 sm:py-20 lg:grid-cols-[1fr_1.05fr] lg:items-center"
      aria-labelledby="local-title"
    >
      <div className="flex flex-col gap-5">
        <h2
          id="local-title"
          className="text-balance text-4xl font-medium leading-[1.04] tracking-[-0.04em] sm:text-[3.15rem]"
        >
          Your recordings never leave your browser.
        </h2>
        <p className="max-w-md text-pretty leading-7 text-muted-foreground">
          Takes are written to the browser&apos;s private file system as you record, so a crash or reload loses at most
          a second. Cuts are an edit list on top: the recording itself is never modified.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/studio" {...buttonLinkProps("outline")}>
            Open the studio
          </Link>
          <a href="#faq" {...buttonLinkProps("outline")}>
            Read the FAQ
          </a>
        </div>
      </div>
      <div className="overflow-hidden rounded-panel border border-control-line bg-black">
        <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-3">
          <p className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
            <HardDrive size={13} aria-hidden />
            cutstream-sessions / your-take
          </p>
          <span className="text-xs font-semibold text-teal">On this device</span>
        </div>
        <ul className="divide-y divide-hairline">
          {STORAGE.map((file) => (
            <li key={file.name} className="flex items-center justify-between gap-4 px-4 py-3 text-xs">
              <span className="font-mono text-ink">{file.name}</span>
              <span className="text-right text-muted-foreground">{file.note}</span>
            </li>
          ))}
        </ul>
        <p className="flex items-center gap-2 border-t border-hairline bg-surface px-4 py-2.5 text-xs text-muted-foreground">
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
        <h2
          id="faq"
          className="scroll-mt-24 text-balance text-4xl font-medium leading-[1.04] tracking-[-0.04em] sm:text-[3.15rem]"
        >
          Questions before you hit record.
        </h2>
        <p className="mt-5 max-w-sm text-pretty leading-7 text-muted-foreground">
          About privacy, platforms, the licence key and refunds.
        </p>
      </div>
      <div className="border-t border-hairline pb-10 lg:mt-24 lg:pb-24">
        {LANDING_FAQ.map((item) => (
          <details key={item.q} className="landing-faq border-b border-hairline">
            <summary className="flex items-center justify-between gap-4 px-5 py-5 text-[15px] font-medium sm:px-10">
              {item.q}
              <Plus size={16} className="landing-faq-icon shrink-0 text-muted-foreground" aria-hidden />
            </summary>
            <p className="max-w-xl px-5 pb-6 text-pretty text-sm leading-6 text-muted-foreground sm:px-10">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function ClosingCta() {
  return (
    <section
      className="landing-corners relative isolate flex flex-col items-start gap-8 overflow-hidden px-5 pb-36 pt-20 sm:px-16 sm:pb-44 sm:pt-28"
      aria-labelledby="cta-title"
    >
      <WaveformShader variant="calm" className="absolute inset-0 -z-20" />
      <div
        className="absolute inset-0 -z-10"
        style={{
          background: "linear-gradient(90deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.45) 55%, rgba(0,0,0,0.1) 100%)",
        }}
        aria-hidden
      />
      <h2
        id="cta-title"
        className="max-w-4xl text-balance text-5xl font-semibold leading-[0.98] tracking-[-0.05em] sm:text-7xl"
      >
        Your next take is already edited.
      </h2>
      <div className="flex flex-wrap gap-2.5">
        <Link href="/studio" className="studio-button h-11 bg-white px-5 text-black">
          Open the studio
        </Link>
        <Link href="/pricing" className="studio-button h-11 border-white/25 bg-white/5 px-5 text-white">
          See pricing
        </Link>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="landing-corners overflow-hidden border-t border-hairline">
      <div className="grid gap-10 px-5 py-12 sm:grid-cols-[1.4fr_1fr_1fr_1fr] sm:px-16">
        <div className="flex flex-col gap-3">
          <Logo />
          <p className="max-w-xs text-sm leading-6 text-muted-foreground">
            The browser screen recorder that cuts dead air while you record and frames it like a studio launch video.
          </p>
        </div>
        <FooterColumn
          title="Product"
          links={[
            { label: "Studio", href: "/studio" },
            { label: "Pricing", href: "/pricing" },
            ...(EXTENSION_URL ? [{ label: "Chrome extension", href: EXTENSION_URL }] : []),
            { label: "Source code", href: SOURCE_URL },
          ]}
        />
        <FooterColumn
          title="Learn"
          links={[
            { label: "How it works", href: "#how" },
            { label: "FAQ", href: "#faq" },
          ]}
        />
        <FooterColumn title="Legal" links={[...LEGAL_LINKS]} />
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
      <p className="landing-label">{title}</p>
      {links.map((link) =>
        link.href.startsWith("#") || link.href.startsWith("http") ? (
          <a
            key={link.label}
            href={link.href}
            className="studio-link -my-1 py-1 text-sm"
            {...(link.href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})}
          >
            {link.label}
          </a>
        ) : (
          <Link key={link.label} href={link.href} className="studio-link -my-1 py-1 text-sm">
            {link.label}
          </Link>
        ),
      )}
    </div>
  );
}
