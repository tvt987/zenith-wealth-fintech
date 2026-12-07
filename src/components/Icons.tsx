import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

export function ZenithLogoIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" {...props}>
      <rect width="36" height="36" rx="8" fill="#0B3D2E" stroke="#A67C2E" strokeOpacity="0.75" strokeWidth="1.2" />
      <rect x="3" y="3" width="30" height="30" rx="5.5" stroke="#D4AE5E" strokeOpacity="0.28" strokeWidth="0.75" />
      <path d="M10.5 11.5H25.5L11.5 24.5H25.5" stroke="#E5C886" strokeWidth="2.1" strokeLinecap="square" strokeLinejoin="miter" />
      <path d="M10.5 24.5L18 17.5" stroke="#F7F5F0" strokeOpacity="0.7" strokeWidth="1.35" strokeLinecap="square" />
      <circle cx="25.5" cy="11.5" r="1.9" fill="#D4AE5E" />
    </svg>
  );
}

export function SunIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <circle cx="10" cy="10" r="3.5" />
      <path d="M10 2.5V4.5M10 15.5V17.5M2.5 10H4.5M15.5 10H17.5M4.7 4.7L6.1 6.1M13.9 13.9L15.3 15.3M15.3 4.7L13.9 6.1M6.1 13.9L4.7 15.3" strokeLinecap="round" />
    </svg>
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <path d="M15.8 12.6A6.5 6.5 0 0 1 7.4 4.2a6.5 6.5 0 1 0 8.4 8.4Z" strokeLinejoin="round" />
    </svg>
  );
}

export function PrinterIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <path d="M5 7V3h10v4M5 14H3.5A1.5 1.5 0 0 1 2 12.5v-3A1.5 1.5 0 0 1 3.5 8h13A1.5 1.5 0 0 1 18 9.5v3a1.5 1.5 0 0 1-1.5 1.5H15" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="5" y="11.5" width="10" height="5.5" rx="0.8" />
    </svg>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <path d="M10 3v9.5m0 0-3.5-3.5M10 12.5l3.5-3.5M3.5 15.5v1a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function BookmarkIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <path d="M5 3.5h10a1 1 0 0 1 1 1V17l-6-3.5L4 17V4.5a1 1 0 0 1 1-1Z" strokeLinejoin="round" />
    </svg>
  );
}

export function TrendUpIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" {...props}>
      <path d="M3 14.5 8 9.5l3.5 3 5.5-6.5M13 6h4v4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SlidersIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <path d="M3 5h14M3 10h14M3 15h14" strokeLinecap="round" />
      <circle cx="7" cy="5" r="1.8" fill="currentColor" />
      <circle cx="13" cy="10" r="1.8" fill="currentColor" />
      <circle cx="8.5" cy="15" r="1.8" fill="currentColor" />
    </svg>
  );
}

export function ShieldCheckIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <path d="M10 2.5 16.5 5v4.5c0 4.1-2.8 6.9-6.5 8-3.7-1.1-6.5-3.9-6.5-8V5L10 2.5Z" strokeLinejoin="round" />
      <path d="M7.2 10.2 9.1 12l3.8-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <path d="M16.5 9.5A6.5 6.5 0 1 1 14.6 5M16.5 3.5V6h-2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SyncIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <path d="M4.5 7.5h11l-2.5-2.5M15.5 12.5h-11l2.5 2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true" {...props}>
      <path d="M4.5 10.5 8.2 14l7.3-8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" {...props}>
      <path d="M5 5l10 10M15 5 5 15" strokeLinecap="round" />
    </svg>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <rect x="7" y="7" width="9.5" height="9.5" rx="1.5" />
      <path d="M13 7V4.5A1.5 1.5 0 0 0 11.5 3H4.5A1.5 1.5 0 0 0 3 4.5v7A1.5 1.5 0 0 0 4.5 13H7" strokeLinecap="round" />
    </svg>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <path d="M3.5 5.5h13M8 3.5h4M5.5 5.5l.8 10.5a1 1 0 0 0 1 .9h5.4a1 1 0 0 0 1-.9l.8-10.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" {...props}>
      <path d="M4 10h12m0 0-4.5-4.5M16 10l-4.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function QrCodeIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <rect x="3" y="3" width="5" height="5" rx="0.8" />
      <rect x="12" y="3" width="5" height="5" rx="0.8" />
      <rect x="3" y="12" width="5" height="5" rx="0.8" />
      <path d="M12 12h2v2h-2v-2Zm3 3h2v2h-2v-2Zm-3 2h2m3-5h0" strokeLinecap="round" />
    </svg>
  );
}

export function ActivityIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" {...props}>
      <path d="M2.5 10.5h3l2-5.5 3.5 10 2.2-4.5h4.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ScaleIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <path d="M10 3v14M6 17h8M4 6.5h12" strokeLinecap="round" />
      <path d="M4 6.5 2.5 11.5h3L4 6.5Zm12 0-1.5 5h3L16 6.5Z" strokeLinejoin="round" />
    </svg>
  );
}

export function TargetIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <circle cx="10" cy="10" r="7" />
      <circle cx="10" cy="10" r="3.6" />
      <circle cx="10" cy="10" r="1.2" fill="currentColor" />
    </svg>
  );
}

export function SparklesIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <path d="M10 2.5 11.7 7.3 16.5 9 11.7 10.7 10 15.5 8.3 10.7 3.5 9 8.3 7.3 10 2.5Z" strokeLinejoin="round" />
      <path d="M15.5 13.5 16.3 15.2 18 16l-1.7.8-.8 1.7-.8-1.7L13 16l1.7-.8.8-1.7Z" strokeLinejoin="round" />
    </svg>
  );
}

export function GlobeIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <circle cx="10" cy="10" r="7.2" />
      <ellipse cx="10" cy="10" rx="3.4" ry="7.2" />
      <path d="M3.2 7.5h13.6M3.2 12.5h13.6" strokeLinecap="round" />
    </svg>
  );
}

export function LayersIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <path d="M10 3.2 17 7l-7 3.8L3 7l7-3.8Z" strokeLinejoin="round" />
      <path d="m3 10.5 7 3.8 7-3.8M3 14l7 3.8 7-3.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LandmarkIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <path d="M2.5 7.5 10 3l7.5 4.5H2.5Z" strokeLinejoin="round" />
      <path d="M4.5 7.5V15M8.2 7.5V15M11.8 7.5V15M15.5 7.5V15M2.5 15h15M2 17.5h16" strokeLinecap="round" />
    </svg>
  );
}

export function FileTextIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <path d="M5.5 2.5h6.2L15.5 6.3V16.5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1Z" strokeLinejoin="round" />
      <path d="M11.5 2.5v4h4M7.2 10h5.6M7.2 13h5.6M7.2 7h2.4" strokeLinecap="round" />
    </svg>
  );
}

export function CompassTourIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <circle cx="10" cy="10" r="7.2" />
      <path d="m13.4 6.6-1.9 4.9-4.9 1.9 1.9-4.9 4.9-1.9Z" strokeLinejoin="round" />
      <circle cx="10" cy="10" r="1" fill="currentColor" />
    </svg>
  );
}

export function VolumeOnIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <path d="M3.5 8h3l4-3.5v11L6.5 12h-3a.8.8 0 0 1-.8-.8V8.8a.8.8 0 0 1 .8-.8Z" strokeLinejoin="round" />
      <path d="M13.5 7.4a3.8 3.8 0 0 1 0 5.2M15.8 5.4a6.6 6.6 0 0 1 0 9.2" strokeLinecap="round" />
    </svg>
  );
}

export function VolumeOffIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" {...props}>
      <path d="M3.5 8h3l4-3.5v11L6.5 12h-3a.8.8 0 0 1-.8-.8V8.8a.8.8 0 0 1 .8-.8Z" strokeLinejoin="round" />
      <path d="m13.2 7.5 4 5m0-5-4 5" strokeLinecap="round" />
    </svg>
  );
}
