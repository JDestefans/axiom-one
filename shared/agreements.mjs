export function pendingAgreements(rows) {
  return rows.filter(row => row.is_current && row.mandatory && !row.accepted_at);
}

export function acceptanceRequest(row, affirmed) {
  if (affirmed !== true || !row.is_current || !/^[a-f0-9]{64}$/.test(row.document_sha256)) {
    throw new Error('Review and affirm the current agreement first.');
  }
  return { agreement: row.id, expected_hash: row.document_sha256, affirmed };
}

export function agreementDownload(row) {
  if (!row.accepted_at) throw new Error('This agreement has no acceptance receipt.');
  const slug = row.kind.replace(/[^a-z0-9_]/g, '');
  return {
    filename: `AXIOM-${slug}-v${row.revision}.txt`,
    text: `${row.title}\nVersion ${row.revision}\nEffective ${row.effective_at}\nAccepted ${row.accepted_at}\nDocument SHA-256 ${row.document_sha256}\n\n${row.content}`,
  };
}
