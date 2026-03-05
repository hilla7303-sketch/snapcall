import Image from "next/image";

type BrandLogoProps = {
  className?: string;
  showTagline?: boolean;
  mode?: "default" | "header";
};

export function BrandLogo({
  className = "",
  showTagline = true,
  mode = "default",
}: BrandLogoProps) {
  const isHeader = mode === "header";

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <Image
        src="/logo-chipin.png"
        alt="ChipIn.us logo"
        width={isHeader ? 96 : 64}
        height={isHeader ? 96 : 64}
        className={isHeader ? "-my-5 h-24 w-24 max-w-none object-contain" : "h-16 w-16 object-contain"}
        priority
      />
      {showTagline ? (
        <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-red-600">
          The Great American Golf Trip
        </p>
      ) : null}
    </div>
  );
}
