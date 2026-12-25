const assets = "/assets";
export default function CricketAssetsPreview() {
  return <main className="min-h-screen bg-white p-8 text-[#14532D]">
    <h1 className="mb-6 text-xl font-semibold">Cricket assets</h1>
    <div className="flex flex-wrap items-end gap-8">
      {[["mumbai-mariners.svg", "Mumbai", 32], ["delhi-falcons.svg", "Delhi", 32], ["bat.svg", "Bat", 16], ["ball.svg", "Ball", 16], ["player-placeholder.svg", "Avatar", 64]].map(([file, label, size]) => <figure key={file} className="space-y-2"><img src={`${assets}/${file}`} alt={label} width={size} height={size}/><figcaption className="text-sm">{label} · {size}px</figcaption></figure>)}
    </div>
    <figure className="mt-10"><figcaption className="mb-2 text-sm">Header · 1200 × 200px</figcaption><div className="overflow-x-auto"><div className="relative h-[200px] w-[1200px] overflow-hidden rounded-lg" style={{ backgroundImage: `url(${assets}/header-bg.svg)`, backgroundSize: "cover" }}><div className="relative p-8"><p className="text-sm font-medium">Live cricket</p><h2 className="mt-2 text-3xl font-bold">Match centre</h2></div></div></div></figure>
  </main>;
}
