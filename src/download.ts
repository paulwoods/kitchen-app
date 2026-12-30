// Downloads a file named after a Project: its name, less what is unsafe in a file name, then `ending`.
export function download(file: Blob, name: string, ending: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = `${name.replace(/[^\w -]+/g, '_')}${ending}`
  a.click()
  URL.revokeObjectURL(a.href)
}
