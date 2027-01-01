import { useContext, useState } from 'react';
import { PlayerAvatar, PhotoOnClick, ShowPhotos, FullPhoto } from './Avatar.jsx';

const RING = 'linear-gradient(135deg,#4CC3DE,#3A86D4 35%,#E9488A 70%,#F5821F)';

/** The player on stage: a large square frame for a photo, a round one for the cartoon. */
export default function StagePhoto({ player, soldColor, compact = false }) {
  const [broken, setBroken] = useState('');
  const onClickOnly = useContext(PhotoOnClick);
  const [shown, setShown] = useState(false);
  const [full, setFull] = useState(false);
  const show = useContext(ShowPhotos);
  const available = show && player.photo && broken !== player.photo;
  const photo = available && (!onClickOnly || shown);
  return (
    <div
      className={`aspect-square shrink-0 animate-pop p-1.5 shadow-[0_18px_40px_rgba(38,58,128,0.18)] ${
        photo ? `${compact ? 'w-[clamp(180px,min(44cqi,38vh),420px)]' : 'w-[clamp(220px,min(55cqi,48vh),460px)]'} rounded-[2rem]` : 'w-[clamp(120px,min(30cqi,30vh),260px)] rounded-full'
      }`}
      style={{ background: soldColor || RING }}
    >
      {photo ? (
        <>
          <button type="button" onClick={() => setFull(true)} aria-label={`Open full photo of ${player.name}`} className="block h-full w-full cursor-zoom-in">
            <img referrerPolicy="no-referrer" src={player.photo} alt={player.name} onError={() => setBroken(player.photo)} className="h-full w-full rounded-[1.65rem] bg-white object-cover object-top" />
          </button>
          {full && <FullPhoto src={player.photo} name={player.name} onClose={() => setFull(false)} />}
        </>
      ) : (
        <div className="relative h-full w-full">
          <PlayerAvatar name={player.name} category={player.category} jersey={soldColor} size="100%" className="rounded-full bg-white" />
          {available && (
            <button type="button" onClick={() => setShown(true)} className="absolute inset-x-0 bottom-1 mx-auto w-max cursor-pointer rounded-full bg-navy px-4 py-2 text-sm font-bold text-white shadow-lg">View photo</button>
          )}
        </div>
      )}
    </div>
  );
}
