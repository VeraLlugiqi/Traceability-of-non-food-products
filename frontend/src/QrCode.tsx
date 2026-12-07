import { useMemo } from "react";
import { qrSvg, svgDataUrl } from "./qr";

export function QrCode({
  url,
  label,
  filename,
}: {
  url: string;
  label: string;
  filename: string;
}) {
  const dataUrl = useMemo(() => svgDataUrl(qrSvg(url)), [url]);
  return (
    <figure className="qr-figure">
      <img
        className="qr-image"
        src={dataUrl}
        alt={"QR code that opens the public page for " + label}
        width={176}
        height={176}
      />
      <figcaption>
        <strong>{label}</strong>
        <code className="qr-url">{url}</code>
        <a className="secondary" href={dataUrl} download={filename}>
          Download SVG
        </a>
      </figcaption>
    </figure>
  );
}
