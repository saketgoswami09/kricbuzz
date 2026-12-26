import india from "flag-icons/flags/4x3/in.svg";
import australia from "flag-icons/flags/4x3/au.svg";
import pakistan from "flag-icons/flags/4x3/pk.svg";
import england from "flag-icons/flags/4x3/gb-eng.svg";
import southAfrica from "flag-icons/flags/4x3/za.svg";
import newZealand from "flag-icons/flags/4x3/nz.svg";
import sriLanka from "flag-icons/flags/4x3/lk.svg";

const countries = {
  India: { code: "IND", src: india },
  Australia: { code: "AUS", src: australia },
  Pakistan: { code: "PAK", src: pakistan },
  England: { code: "ENG", src: england },
  "South Africa": { code: "SA", src: southAfrica },
  "New Zealand": { code: "NZ", src: newZealand },
  "Sri Lanka": { code: "SL", src: sriLanka }
};
export type Country = keyof typeof countries;

export function teamCode(team: string) {
  return Object.hasOwn(countries, team) ? countries[team as Country].code : team;
}

export function CountryFlag({ team }: { team: string }) {
  if (!Object.hasOwn(countries, team)) return null;
  const { src, code } = countries[team as Country];
  return <img className="country-flag" data-flag={code} src={src} width="28" height="21" alt="" />;
}
