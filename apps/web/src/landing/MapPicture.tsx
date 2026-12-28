/** The picture of North America, in the colors of the device's mode. */
const MapPicture = ({ className }: { className?: string }) => (
    <picture>
        <source
            media="(prefers-color-scheme: dark)"
            srcSet="/landing/north-america-dark.webp"
        />
        <img
            src="/landing/north-america-light.webp"
            alt=""
            width={1800}
            height={1125}
            className={className}
        />
    </picture>
);

export default MapPicture;
