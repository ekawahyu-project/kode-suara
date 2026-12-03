function formatFileStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function triggerDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportLogsToCSV(logs) {
  const headers = [
    'ID',
    'Waktu (ISO)',
    'Nama Mahasiswa',
    'NIM',
    'Device ID',
    'Token',
    'Checksum Valid',
    'Mode Sinyal',
    'SNR (dB)',
    'Status',
  ];

  const rows = (logs || []).map((row) => [
    row.id,
    row.timestamp,
    row.studentName,
    row.nim,
    row.deviceId,
    row.token,
    row.checksumValid ? 'VALID' : 'CORRUPT',
    row.mode,
    row.snrDb ?? 0,
    row.status,
  ]);

  const csvContent = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\r\n');

  triggerDownload(
    `\uFEFF${csvContent}`,
    `kodesuara-kehadiran-${formatFileStamp()}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportLogsToJSON(logs) {
  const payload = {
    exportedAt: new Date().toISOString(),
    system: 'KODE-SUARA 16-FSK Acoustic Attendance',
    totalRecords: (logs || []).length,
    records: logs || [],
  };
  triggerDownload(
    JSON.stringify(payload, null, 2),
    `kodesuara-kehadiran-${formatFileStamp()}.json`,
    'application/json;charset=utf-8;'
  );
}
