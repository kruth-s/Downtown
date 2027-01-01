interface FooterProps {
  weatherDescription: string;
}

export function Footer({ weatherDescription }: FooterProps) {
  return (
    <footer className="mt-12 border-t border-white/[0.06] bg-black/30 py-7">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <span className="font-display font-semibold text-zinc-300">NammaSplit</span> · Bengaluru
          multimodal commute planner &amp; 3D Namma Metro twin.
        </div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px]">
          <span>MapLibre</span>
          <span>·</span>
          <span>Leaflet</span>
          <span>·</span>
          <span>Three.js</span>
          <span>·</span>
          <span>OSRM</span>
          <span>·</span>
          <span className="text-zinc-400">{weatherDescription}</span>
        </div>
      </div>
    </footer>
  );
}
