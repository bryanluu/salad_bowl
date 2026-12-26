import { useState, type ImgHTMLAttributes } from "react"

type FadeInImageProps = ImgHTMLAttributes<HTMLImageElement> & {
  // Classes for the slot around the image, which holds its space (CSS gives
  // it a width and an aspect-ratio) and shows a soft pulse until it loads.
  slotClassName: string
}

// An image that fades in once loaded, in a slot that keeps its size, so
// nothing around it moves when it arrives.
function FadeInImage({ slotClassName, className, onLoad, ...props }: FadeInImageProps) {
  const [loaded, setLoaded] = useState(false)
  return (
    <span className={`image-slot ${slotClassName}`} data-loaded={loaded}>
      <img
        {...props}
        // Already loaded (from the cache) before React saw it: onLoad won't
        // fire, so check once it's in the page.
        ref={(img) => { if (img?.complete && img.naturalWidth > 0) setLoaded(true) }}
        className={className ? `image-slot__img ${className}` : "image-slot__img"}
        onLoad={(event) => { setLoaded(true); onLoad?.(event) }}
      />
    </span>
  )
}

export default FadeInImage
