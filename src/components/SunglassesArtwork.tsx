import type { Product } from "@/lib/types";

interface Props {
  frameType: Product["frameType"];
  frameHex: string;
  lensHex: string;
  className?: string;
}

export function SunglassesArtwork({
  frameType,
  frameHex,
  lensHex,
  className = "w-full h-full",
}: Props) {
  const renderLenses = () => {
    switch (frameType) {
      case "round":
        return (
          <>
            <circle cx="95" cy="82" r="36" fill={lensHex} stroke={frameHex} strokeWidth="7" />
            <circle cx="205" cy="82" r="36" fill={lensHex} stroke={frameHex} strokeWidth="7" />
            <path d="M131 78 Q150 66 169 78" fill="none" stroke={frameHex} strokeWidth="6" strokeLinecap="round" />
            <path d="M24 72 L59 76" stroke={frameHex} strokeWidth="6" strokeLinecap="round" />
            <path d="M241 76 L276 72" stroke={frameHex} strokeWidth="6" strokeLinecap="round" />
            <ellipse cx="81" cy="70" rx="12" ry="5" fill="#fff" opacity="0.22" transform="rotate(-25 81 70)" />
            <ellipse cx="191" cy="70" rx="12" ry="5" fill="#fff" opacity="0.22" transform="rotate(-25 191 70)" />
          </>
        );
      case "aviator":
        return (
          <>
            <path
              d="M52 58 Q95 52 134 62 Q138 112 96 122 Q54 118 52 58 Z"
              fill={lensHex}
              stroke={frameHex}
              strokeWidth="6.5"
              strokeLinejoin="round"
            />
            <path
              d="M248 58 Q205 52 166 62 Q162 112 204 122 Q246 118 248 58 Z"
              fill={lensHex}
              stroke={frameHex}
              strokeWidth="6.5"
              strokeLinejoin="round"
            />
            <path d="M128 58 Q150 53 172 58" fill="none" stroke={frameHex} strokeWidth="5" strokeLinecap="round" />
            <path d="M133 74 Q150 68 167 74" fill="none" stroke={frameHex} strokeWidth="5" strokeLinecap="round" />
            <path d="M22 62 L52 62" stroke={frameHex} strokeWidth="5.5" strokeLinecap="round" />
            <path d="M248 62 L278 62" stroke={frameHex} strokeWidth="5.5" strokeLinecap="round" />
            <path d="M68 68 L108 66 L76 106 Z" fill="#fff" opacity="0.16" />
            <path d="M182 68 L222 66 L190 106 Z" fill="#fff" opacity="0.16" />
          </>
        );
      case "cat_eye":
        return (
          <>
            <path
              d="M38 56 Q88 58 134 68 Q128 112 88 112 Q52 108 46 76 Z"
              fill={lensHex}
              stroke={frameHex}
              strokeWidth="7.5"
              strokeLinejoin="round"
            />
            <path
              d="M262 56 Q212 58 166 68 Q172 112 212 112 Q248 108 254 76 Z"
              fill={lensHex}
              stroke={frameHex}
              strokeWidth="7.5"
              strokeLinejoin="round"
            />
            <path d="M132 70 Q150 62 168 70" fill="none" stroke={frameHex} strokeWidth="6.5" strokeLinecap="round" />
            <path d="M18 58 L40 58" stroke={frameHex} strokeWidth="6" strokeLinecap="round" />
            <path d="M260 58 L282 58" stroke={frameHex} strokeWidth="6" strokeLinecap="round" />
            <ellipse cx="78" cy="74" rx="14" ry="4" fill="#fff" opacity="0.22" transform="rotate(-18 78 74)" />
            <ellipse cx="198" cy="74" rx="14" ry="4" fill="#fff" opacity="0.22" transform="rotate(-18 198 74)" />
          </>
        );
      case "sport":
        return (
          <>
            <path
              d="M38 56 Q150 44 262 56 L252 104 Q212 118 170 96 L150 84 L130 96 Q88 118 48 104 Z"
              fill={lensHex}
              stroke={frameHex}
              strokeWidth="7.5"
              strokeLinejoin="round"
            />
            <path d="M18 62 L40 60" stroke={frameHex} strokeWidth="8" strokeLinecap="round" />
            <path d="M260 60 L282 62" stroke={frameHex} strokeWidth="8" strokeLinecap="round" />
            <path d="M62 64 L136 58 L92 98 Z" fill="#fff" opacity="0.18" />
            <path d="M174 58 L238 64 L196 98 Z" fill="#fff" opacity="0.18" />
          </>
        );
      case "square":
        return (
          <>
            <rect x="46" y="52" width="90" height="62" rx="10" fill={lensHex} stroke={frameHex} strokeWidth="8" />
            <rect x="164" y="52" width="90" height="62" rx="10" fill={lensHex} stroke={frameHex} strokeWidth="8" />
            <path d="M136 68 Q150 60 164 68" fill="none" stroke={frameHex} strokeWidth="7" />
            <path d="M20 62 L46 62" stroke={frameHex} strokeWidth="7" strokeLinecap="round" />
            <path d="M254 62 L280 62" stroke={frameHex} strokeWidth="7" strokeLinecap="round" />
            <path d="M58 62 L106 62 L72 102 Z" fill="#fff" opacity="0.17" />
            <path d="M176 62 L224 62 L190 102 Z" fill="#fff" opacity="0.17" />
          </>
        );
      case "wayfarer":
      default:
        return (
          <>
            <path
              d="M42 54 L136 58 Q134 114 88 114 Q48 112 42 54 Z"
              fill={lensHex}
              stroke={frameHex}
              strokeWidth="8.5"
              strokeLinejoin="round"
            />
            <path
              d="M258 54 L164 58 Q166 114 212 114 Q252 112 258 54 Z"
              fill={lensHex}
              stroke={frameHex}
              strokeWidth="8.5"
              strokeLinejoin="round"
            />
            <path d="M134 62 Q150 56 166 62" fill="none" stroke={frameHex} strokeWidth="7.5" />
            <circle cx="52" cy="63" r="2.6" fill="#e5e7eb" />
            <circle cx="248" cy="63" r="2.6" fill="#e5e7eb" />
            <path d="M18 58 L44 58" stroke={frameHex} strokeWidth="7" strokeLinecap="round" />
            <path d="M256 58 L282 58" stroke={frameHex} strokeWidth="7" strokeLinecap="round" />
            <path d="M56 64 L106 64 L72 104 Z" fill="#fff" opacity="0.17" />
            <path d="M178 64 L228 64 L194 104 Z" fill="#fff" opacity="0.17" />
          </>
        );
    }
  };

  return (
    <svg
      viewBox="0 0 300 160"
      className={className}
      role="img"
      aria-label={`${frameType} sunglasses preview`}
    >
      <ellipse cx="150" cy="138" rx="95" ry="10" fill="#0f172a" opacity="0.08" />
      {renderLenses()}
    </svg>
  );
}
