import { useState } from 'react';
import { Modal } from './Modal.jsx';

/** Reset needs the admin password typed again. */
export default function ResetDialog({ password, note, onConfirm, onCancel }) {
  const [typed, setTyped] = useState('');
  const [wrong, setWrong] = useState(false);
  const submit = (e) => {
    e.preventDefault();
    if (typed !== password) { setWrong(true); return; }
    onConfirm();
  };
  return (
    <Modal title="Reset auction?" onClose={onCancel}>
      <form onSubmit={submit}>
        <p className="mb-5 text-xl leading-snug text-navy2">
          This clears all imported data and every sale. A backup is saved first and an Excel copy is downloaded.{note}
        </p>
        <label className="mb-1 block font-semibold text-navy2" htmlFor="reset-password">Admin password</label>
        <input
          id="reset-password"
          type="password"
          autoComplete="off"
          autoFocus
          value={typed}
          onChange={(e) => { setTyped(e.target.value); setWrong(false); }}
          className="min-h-12 w-full rounded-xl border-2 border-line bg-white px-4 text-lg text-navy"
        />
        <p className="mb-5 mt-2 min-h-6 font-semibold text-lose" role="alert">{wrong ? 'Wrong password. Nothing was deleted.' : ''}</p>
        <div className="flex flex-col-reverse gap-3 sm:flex-row">
          <button type="button" onClick={onCancel} className="font-display min-h-14 flex-1 rounded-xl border-2 border-line text-xl font-bold text-navy hover:bg-paper">
            CANCEL
          </button>
          <button type="submit" disabled={!typed} className="font-display min-h-14 flex-1 rounded-xl bg-lose text-xl font-bold text-white hover:bg-red-700 disabled:opacity-40">
            YES, RESET
          </button>
        </div>
      </form>
    </Modal>
  );
}
