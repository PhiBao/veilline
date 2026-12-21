import { useLens } from "../hooks/useLens.tsx";
import { useWallet } from "../hooks/useWallet.tsx";

export default function PrivacyLens() {
  const { lens, setLens } = useLens();
  const { isConnected, connect } = useWallet();

  const chooseMine = async () => {
    if (!isConnected) {
      try {
        await connect();
      } catch {
        return; // wallet error surfaces in the page; stay in Observer
      }
    }
    setLens("mine");
  };

  return (
    <div className="lens" role="group" aria-label="Privacy lens">
      <button
        type="button"
        className={lens === "observer" ? "lens-btn lens-active" : "lens-btn"}
        aria-pressed={lens === "observer"}
        title="Public view — ciphertext only"
        onClick={() => setLens("observer")}
      >
        Observer
      </button>
      <button
        type="button"
        className={lens === "mine" ? "lens-btn lens-active" : "lens-btn"}
        aria-pressed={lens === "mine"}
        title="Only your wallet can decrypt your file"
        onClick={() => void chooseMine()}
      >
        My view
      </button>
    </div>
  );
}
