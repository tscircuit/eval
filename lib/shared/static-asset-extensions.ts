export const STATIC_ASSET_EXTENSIONS = [
  ".glb",
  ".kicad_mod",
  ".gltf",
  ".obj",
  ".stl",
  ".step",
  ".stp",
]

export const isStaticAssetPath = (path: string) => {
  const withoutQueryOrHash = path.trim().split(/[?#]/, 1)[0] ?? ""
  const baseName =
    withoutQueryOrHash.replaceAll("\\", "/").split("/").pop()?.toLowerCase() ??
    ""
  return STATIC_ASSET_EXTENSIONS.some(
    (ext) => baseName.endsWith(ext) && baseName.length > ext.length,
  )
}
