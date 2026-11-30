import { ANYWHERE_LABEL } from '../../../shared/types.js';
import { storeInitial } from '../lib/storesForm';
import { describeAnywhereUsage } from '../lib/storesUsage';

export interface StoresAnywhereProps {
  /** Entries on the list that have no store. */
  entryCount: number;
}

/** The built-in Anywhere group: a fixed row that cannot be opened, with a line that says why. */
export function StoresAnywhere({ entryCount }: StoresAnywhereProps) {
  return (
    <section className="section stores-anywhere" aria-labelledby="stores-anywhere-title">
      <div className="row stores-anywhere-row tone-neutral" data-testid="stores-anywhere">
        <span className="tone-swatch stores-anywhere-swatch" aria-hidden="true">
          {storeInitial(ANYWHERE_LABEL)}
        </span>
        <div className="row-main">
          <h2 id="stores-anywhere-title" className="row-title stores-anywhere-title">
            {ANYWHERE_LABEL}
          </h2>
          <span className="row-meta num" data-testid="stores-anywhere-count">
            {describeAnywhereUsage(entryCount)}
          </span>
        </div>
        <span className="badge">Built in</span>
      </div>
      <p className="stores-anywhere-note">
        List entries with no store are grouped under {ANYWHERE_LABEL}. It is part of the app, so
        it cannot be renamed or deleted.
      </p>
    </section>
  );
}
