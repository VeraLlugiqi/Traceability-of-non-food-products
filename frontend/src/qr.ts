import QRCode from "qrcode";

const QUIET_ZONE = 4;

/** Dark modules of the QR code for `text`, as rows of booleans (no quiet zone). */
export function qrMatrix(text: string): boolean[][] {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  const rows: boolean[][] = [];
  for (let row = 0; row < modules.size; row++) {
    const cells: boolean[] = [];
    for (let col = 0; col < modules.size; col++)
      cells.push(!!modules.get(row, col));
    rows.push(cells);
  }
  return rows;
}

/** A standalone SVG document (with the required quiet zone) for `text`. */
export function qrSvg(text: string): string {
  const matrix = qrMatrix(text);
  const size = matrix.length + QUIET_ZONE * 2;
  let path = "";
  matrix.forEach((cells, row) =>
    cells.forEach((dark, col) => {
      if (dark)
        path += `M${col + QUIET_ZONE} ${row + QUIET_ZONE}h1v1h-1z`;
    }),
  );
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">` +
    `<rect width="${size}" height="${size}" fill="#fff"/>` +
    `<path d="${path}" fill="#000"/></svg>`
  );
}

export function svgDataUrl(svg: string): string {
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
