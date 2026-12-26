import { photoPath, type ParliamentPhoto } from "@/lib/country/parliament-photos";

/**
 * A real photograph, shown whole and never recolored: the building, the city,
 * who sits there where the name does not say, the author, the licence and the
 * file on Wikimedia Commons. Art is a `<Plate>`; this is never art.
 */
export function PhotoPlate({ photo }: { photo: ParliamentPhoto }) {
  const { large, small } = photo.served;
  return (
    <figure className="plate" data-photograph="">
      <span className="plate__frame">
        <picture>
          <source type="image/webp" srcSet={`${photoPath(photo, small)} ${small.width}w, ${photoPath(photo, large)} ${large.width}w`} sizes="(max-width: 767px) 100vw, 44rem" />
          <img src={photoPath(photo, large)} width={large.width} height={large.height} alt={photo.alt} loading="lazy" decoding="async" />
        </picture>
      </span>
      <figcaption className="plate__caption">
        {photo.building}, {photo.city}. {photo.note ? `${photo.note} ` : null}
        Photo: {photo.author},{" "}
        {photo.licenceUrl ? <a href={photo.licenceUrl} rel="license external noreferrer">{photo.licence}</a> : photo.licence},{" "}
        <a href={photo.page} rel="external noreferrer">on Wikimedia Commons</a>.
      </figcaption>
    </figure>
  );
}
