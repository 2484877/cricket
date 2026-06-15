import AdGutter from './AdGutter';

/**
 * The main 3-column layout: ad gutter | content | ad gutter.
 * Use <Shell>{children}</Shell> on every authenticated page.
 */
export default function Shell({ children }) {
  return (
    <div className="shell">
      <AdGutter side="left" />
      <main className="shell-main fade-in">{children}</main>
      <AdGutter side="right" />
    </div>
  );
}
