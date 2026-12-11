export function downloadText(filename,text,mime='text/plain') {
  const url = URL.createObjectURL(new Blob([text], {type:mime+';charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
