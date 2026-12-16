// The Worker and userscript share the same suffix validation and naming rules.
export function normalizeExtension(value = '') {
  if (typeof value !== 'string') throw new Error('后缀必须是文字，例如 7z 或 .zip');
  const input = value.trim();
  if (!input) return '';
  const extension = input.startsWith('.') ? input : '.' + input;
  if (extension.length > 40 || !/^\.[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*$/.test(extension)) {
    throw new Error('后缀格式无效，请填写 7z、.zip、tar.gz 等，不要包含路径、空格或特殊符号');
  }
  return extension;
}

export function replaceExtension(name, value = '') {
  const extension = normalizeExtension(value);
  if (!extension) return name;
  const dot = name.lastIndexOf('.');
  const output = (dot > 0 ? name.slice(0, dot) : name) + extension;
  if (output.length > 255) throw new Error('修改后文件名超过 255 个字符，请缩短后缀');
  return output;
}

export function previewNames(names, value = '') {
  const extension = normalizeExtension(value);
  const output = names.map((originalName) => ({
    originalName,
    name: replaceExtension(originalName, extension),
  }));
  if (extension && new Set(output.map((item) => item.name)).size !== output.length) {
    throw new Error('修改后有文件重名，请分批转存这些文件');
  }
  return output;
}
