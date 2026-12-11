import type { CSSProperties } from 'react';
import { collectionLevel, collectionLevelColour, openFloorSvg, packArtOf, packSvg, usesOpenFloor } from '../lib/collectionHeader';
import { MARK } from '../components/Wordmark';
import { CoverArt } from '../components/Covers';
import { currentOrg } from '../lib/admin';
import type { HubCollection } from './catalog';

export function ResourceWorksheetHeader({ title, level, collection }: { title: string; level: string; collection: HubCollection }) {
  const org = currentOrg();
  const logo = org?.brand?.wide || org?.brand?.logo;
  const pack = packArtOf(collection.title);
  const graphic = pack ? packSvg(pack, level) : usesOpenFloor(collection.title) ? openFloorSvg(level) : '';
  return <div className="rh-worksheet-band" style={{ '--rh-level': collectionLevelColour(level) } as CSSProperties}>
    <div className="rh-band-left"><span className="rh-name-box">Name</span><div>{!pack && <span className="rh-band-collection">{collection.title}</span>}<h2>{title}</h2></div></div>
    <div className="rh-band-right"><div className="rh-band-art">{graphic ? <span dangerouslySetInnerHTML={{ __html: graphic }} /> : collection.headerImage ? <img src={collection.headerImage} alt="" /> : <CoverArt cover="preset:waves" classId="" />}</div>{pack ? <div className="rh-pack-chip">{collectionLevel(level) && <span className="lvl">{collectionLevel(level)}</span>}<span className="nm"><span className="pk">{collection.title}</span><span className="by">by <span dangerouslySetInnerHTML={{ __html: MARK('#d98f63') }} /><b>ELT Suite</b></span></span></div> : <div className="rh-brand-chip"><b className="rh-level-badge">{collectionLevel(level)}</b><span>{logo ? <img src={logo} alt={org?.name || 'Organisation'} /> : <strong>ELT Suite</strong>}<small>Resource Hub · {level}</small></span></div>}</div>
  </div>;
}
