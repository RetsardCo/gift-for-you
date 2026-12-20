import QRCode from 'qrcode';
import { formatDateInTimeZone } from '../../shared/time';

export async function generateQrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    width: 240,
    margin: 2,
    color: {
      dark: '#1C1917',
      light: '#FAF7F2',
    },
  });
}

/**
 * Renders a privacy-safe downloadable postal share card (never exposes private letter body).
 */
export async function generateShareCardDataUrl(params: {
  recipientName: string;
  senderName: string;
  unlockAt: string;
  timezone: string;
  recipientUrl: string;
}): Promise<string> {
  const width = 1200;
  const height = 675;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Warm archival ivory card background
  ctx.fillStyle = '#FAF7F2';
  ctx.fillRect(0, 0, width, height);

  // Subtle double postal border
  ctx.strokeStyle = '#8B1E24';
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 28, width - 56, height - 56);
  ctx.strokeStyle = 'rgba(28,25,23,0.18)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(40, 40, width - 80, height - 80);

  // Wax seal medallion top-left
  ctx.fillStyle = '#8B1E24';
  ctx.beginPath();
  ctx.arc(110, 118, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#D9B675';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(110, 118, 25, 0, Math.PI * 2);
  ctx.stroke();

  // Brand heading
  ctx.fillStyle = '#1C1917';
  ctx.font = '600 28px Georgia, serif';
  ctx.fillText('Gift For You', 164, 112);
  ctx.fillStyle = '#57534E';
  ctx.font = '400 17px sans-serif';
  ctx.fillText('Sealed Christmas Gift Box & Letter', 164, 140);

  // Main recipient greeting
  ctx.fillStyle = '#8B1E24';
  ctx.font = '500 20px sans-serif';
  ctx.fillText('A LITTLE SOMETHING IS WAITING FOR', 78, 240);

  ctx.fillStyle = '#1C1917';
  ctx.font = '600 62px Georgia, serif';
  const safeRecipient = params.recipientName.slice(0, 26);
  ctx.fillText(safeRecipient, 78, 315);

  ctx.fillStyle = '#57534E';
  ctx.font = '400 24px Georgia, serif';
  ctx.fillText(`Prepared with care by ${params.senderName.slice(0, 32)}`, 78, 368);

  // Unlock date box
  ctx.fillStyle = '#F3EDE3';
  ctx.fillRect(78, 420, 680, 110);
  ctx.strokeStyle = 'rgba(28,25,23,0.12)';
  ctx.lineWidth = 1;
  ctx.strokeRect(78, 420, 680, 110);

  ctx.fillStyle = '#57534E';
  ctx.font = '600 15px monospace';
  ctx.fillText('OPENS ON SCHEDULE', 104, 458);
  ctx.fillStyle = '#1C1917';
  ctx.font = '600 24px sans-serif';
  ctx.fillText(formatDateInTimeZone(params.unlockAt, params.timezone), 104, 500);

  // QR Code panel on right
  const qrDataUrl = await generateQrDataUrl(params.recipientUrl);
  const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = qrDataUrl;
  });

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(840, 175, 272, 320);
  ctx.strokeStyle = 'rgba(28,25,23,0.14)';
  ctx.strokeRect(840, 175, 272, 320);
  ctx.drawImage(qrImg, 864, 196, 224, 224);

  ctx.fillStyle = '#57534E';
  ctx.font = '500 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Scan to open delivery', 976, 462);
  ctx.textAlign = 'left';

  // Footer note
  ctx.fillStyle = '#78716C';
  ctx.font = '400 15px monospace';
  ctx.fillText('SEALED BY SERVER TIME LOCK · PRIVATE CONTENT PROTECTED UNTIL RELEASE', 78, 604);

  return canvas.toDataURL('image/png');
}
