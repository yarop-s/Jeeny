import campusVideo from '@assets/WhatsApp_Video_2026-11-27_at_10.06.37_PM_1795814950002.mp4';

const base = import.meta.env.BASE_URL;

export default function CampusVideo() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-deep font-body text-paper">
      <div className="absolute left-[6vw] top-[8vh] w-[38vw] bottom-[8vh] flex flex-col justify-between">
        <div>
          <div className="text-[1.6vw] font-bold tracking-[0.12em] text-accent">CAMPUS CONTEXT</div>
          <h1 className="mt-[2vh] font-display font-extrabold text-[4.6vw] leading-[1.02] tracking-tight [text-wrap:balance]">The campus behind the use case.</h1>
        </div>
        <div className="flex flex-col gap-[2vh]">
          <div className="text-[2.2vw] font-semibold">Campus context — not app-operation footage.</div>
          <div className="text-[2vw] text-paper/80">Original video · 29.08 seconds · natural speed</div>
        </div>
        <div className="self-start border-2 border-accent px-[1.2vw] py-[1vh] text-[1.5vw] font-semibold text-accent">PDF: static poster; video plays in the PPTX.</div>
      </div>
      <div className="absolute right-[6vw] top-[50%] -translate-y-1/2 h-[84vh] aspect-[960/944] bg-black">
        <video src={campusVideo} poster={`${base}campus-poster.jpg`} controls preload="metadata" playsInline className="w-full h-full object-contain" />
      </div>
    </div>
  );
}
