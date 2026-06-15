/**
 * Side gutter holding the AdSense slots.
 *
 * Two stacked containers (300x250-ish responsive) on each side. Slot ids are
 * passed in so adsense can target each one independently.
 *
 * Replace the placeholder JSX with the actual <ins class="adsbygoogle"> blocks
 * once your AdSense account is approved. Right now we render a labeled
 * placeholder so you can see the reserved real estate.
 */
export default function AdGutter({ side = 'left' }) {
  const ids = side === 'left'
    ? ['ad-left-top', 'ad-left-bottom']
    : ['ad-right-top', 'ad-right-bottom'];

  return (
    <aside className="ad-gutter" aria-label={`${side} advertising`}>
      {ids.map((id) => (
        <div key={id} id={id} className="ad-slot">
          <div>
            Ad Space
            <small>{id}</small>
          </div>
          {/*
            <ins
              className="adsbygoogle"
              style={{ display: 'block', width: '100%', height: '100%' }}
              data-ad-client="ca-pub-XXXXXXXXXXXXXXXX"
              data-ad-slot="REPLACE_WITH_SLOT_ID"
              data-ad-format="auto"
              data-full-width-responsive="true"
            />
          */}
        </div>
      ))}
    </aside>
  );
}
