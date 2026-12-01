import Image from "next/image";
import type { ProductArtSpec } from "@/data/types";

/**
 * Product image. Shows the product photo when there is one (uploaded through
 * the admin; Cloudinary in production). Otherwise falls back to a drawn,
 * flat packshot silhouette so a product without a photo still looks intentional.
 * `cover` makes a photo fill its box edge to edge (cards, galleries).
 */
export function ProductArt({
  art,
  brand,
  className = "",
  title,
  sizes = "(max-width: 768px) 50vw, 320px",
  cover = false,
  priority = false,
}: {
  art: ProductArtSpec;
  brand: string;
  className?: string;
  title?: string;
  sizes?: string;
  cover?: boolean;
  priority?: boolean;
}) {
  if (art.photo) {
    return (
      <span className={`${className.includes("absolute") ? "" : "relative"} block overflow-clip ${cover ? "" : "rounded-[18%]"} ${className}`}>
        <Image
          src={art.photo}
          alt={title ? art.photoAlt ?? title : ""}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover"
        />
      </span>
    );
  }
  const { kind, color, accent } = art;
  const label = brand.length > 12 ? brand.split(" ")[0] : brand;
  return (
    <svg
      viewBox="0 0 200 200"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <ellipse cx="100" cy="182" rx="62" ry="7" fill="#0E1F1A" opacity="0.09" />
      {kind === "bag" && (
        <g>
          <path d="M52 40 L148 40 L156 176 Q100 184 44 176 Z" fill={color} />
          <path d="M52 40 L148 40 L146 56 L54 56 Z" fill="#0E1F1A" opacity="0.14" />
          <path d="M60 30 L140 30 L148 42 L52 42 Z" fill={color} />
          <path d="M66 30 L134 30" stroke="#0E1F1A" strokeOpacity=".25" strokeWidth="2" strokeDasharray="4 4" />
          <rect x="62" y="86" width="76" height="52" rx="26" fill={accent} />
          <text x="100" y="117" textAnchor="middle" fontSize="15" fontWeight="700" fill={color} fontFamily="var(--font-heading)">
            {label}
          </text>
          <circle cx="100" cy="158" r="6" fill={accent} opacity=".7" />
        </g>
      )}
      {kind === "can" && (
        <g>
          <rect x="58" y="56" width="84" height="118" rx="10" fill={color} />
          <ellipse cx="100" cy="56" rx="42" ry="10" fill="#0E1F1A" opacity=".2" />
          <ellipse cx="100" cy="54" rx="42" ry="10" fill={color} />
          <ellipse cx="100" cy="54" rx="32" ry="6" fill="#fff" opacity=".35" />
          <rect x="58" y="92" width="84" height="46" fill={accent} />
          <text x="100" y="121" textAnchor="middle" fontSize="14" fontWeight="700" fill={color} fontFamily="var(--font-heading)">
            {label}
          </text>
          <rect x="58" y="160" width="84" height="5" fill="#0E1F1A" opacity=".12" />
        </g>
      )}
      {kind === "box" && (
        <g>
          <path d="M54 62 L130 48 L150 62 L150 172 L54 172 Z" fill={color} />
          <path d="M130 48 L150 62 L150 172 L130 166 Z" fill="#0E1F1A" opacity=".18" />
          <rect x="54" y="62" width="76" height="110" fill={color} />
          <rect x="64" y="94" width="56" height="44" rx="8" fill={accent} />
          <text x="92" y="121" textAnchor="middle" fontSize="12" fontWeight="700" fill={color} fontFamily="var(--font-heading)">
            {label}
          </text>
        </g>
      )}
      {kind === "tub" && (
        <g>
          <path d="M58 70 L142 70 L134 174 L66 174 Z" fill={color} />
          <rect x="52" y="56" width="96" height="20" rx="6" fill={accent} />
          <rect x="52" y="70" width="96" height="6" fill="#0E1F1A" opacity=".12" />
          <circle cx="100" cy="124" r="26" fill={accent} />
          <text x="100" y="129" textAnchor="middle" fontSize="11" fontWeight="700" fill={color} fontFamily="var(--font-heading)">
            {label}
          </text>
        </g>
      )}
      {kind === "bottle" && (
        <g>
          <rect x="88" y="30" width="24" height="22" rx="4" fill="#0E1F1A" />
          <path d="M80 52 L120 52 L132 74 L132 172 Q100 180 68 172 L68 74 Z" fill={color} />
          <rect x="68" y="100" width="64" height="48" fill={accent} />
          <text x="100" y="129" textAnchor="middle" fontSize="11" fontWeight="700" fill={color} fontFamily="var(--font-heading)">
            {label}
          </text>
          <rect x="74" y="78" width="6" height="16" rx="3" fill="#fff" opacity=".35" />
        </g>
      )}
      {kind === "ball" && (
        <g>
          <circle cx="78" cy="128" r="40" fill={color} />
          <path d="M42 112 Q78 136 114 112" stroke={accent} strokeWidth="6" fill="none" strokeLinecap="round" />
          <circle cx="132" cy="146" r="28" fill={color} opacity=".85" />
          <path d="M106 138 Q132 154 158 138" stroke={accent} strokeWidth="5" fill="none" strokeLinecap="round" />
          <circle cx="132" cy="80" r="22" fill={color} opacity=".7" />
          <circle cx="66" cy="112" r="8" fill="#fff" opacity=".35" />
        </g>
      )}
      {kind === "bone" && (
        <g transform="rotate(-24 100 110)">
          <rect x="62" y="98" width="76" height="26" rx="10" fill={color} />
          <circle cx="58" cy="96" r="18" fill={color} />
          <circle cx="58" cy="126" r="18" fill={color} />
          <circle cx="142" cy="96" r="18" fill={color} />
          <circle cx="142" cy="126" r="18" fill={color} />
          <path d="M70 111 L130 111" stroke={accent} strokeWidth="4" strokeDasharray="6 6" strokeLinecap="round" />
        </g>
      )}
      {kind === "bed" && (
        <g>
          <path d="M30 128 Q30 92 64 92 L136 92 Q170 92 170 128 L170 160 Q100 176 30 160 Z" fill={color} />
          <ellipse cx="100" cy="134" rx="56" ry="18" fill={accent} />
          <path d="M30 128 Q100 150 170 128" stroke="#0E1F1A" strokeOpacity=".15" strokeWidth="3" fill="none" />
          <circle cx="100" cy="128" r="3" fill={color} opacity=".5" />
        </g>
      )}
      {kind === "rope" && (
        <g>
          <path d="M40 150 C70 110, 130 150, 160 70" stroke={color} strokeWidth="18" fill="none" strokeLinecap="round" />
          <path d="M40 150 C70 110, 130 150, 160 70" stroke={accent} strokeWidth="18" fill="none" strokeDasharray="6 10" strokeLinecap="round" opacity=".7" />
          <circle cx="40" cy="152" r="16" fill={color} />
          <circle cx="100" cy="126" r="16" fill={color} />
          <circle cx="160" cy="68" r="16" fill={color} />
          <path d="M28 166 l-8 12 M36 168 l-2 14 M46 166 l6 12" stroke={color} strokeWidth="4" strokeLinecap="round" />
        </g>
      )}
      {kind === "wand" && (
        <g>
          <path d="M44 170 L136 50" stroke="#0E1F1A" strokeWidth="6" strokeLinecap="round" />
          <path d="M136 50 Q150 70 146 98" stroke="#0E1F1A" strokeWidth="2" fill="none" />
          <path d="M146 98 q-20 20 -10 48 q20 -14 22 -46 z" fill={color} />
          <path d="M146 98 q18 14 22 44 q-22 -6 -24 -42 z" fill={accent} stroke={color} strokeWidth="2" />
          <circle cx="146" cy="100" r="7" fill="#FF6B3D" />
        </g>
      )}
    </svg>
  );
}
