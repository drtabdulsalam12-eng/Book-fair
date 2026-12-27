const paths: Record<string, string> = {
  menu: "M4 6h16M4 12h16M4 18h16",
  house: "M4 11 12 4l8 7v9h-5v-6H9v6H4v-9Z",
  save: "M7 4h10v16l-5-4-5 4V4Z",
  link: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1m2 4a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",
  flag: "M5 21V4h12l-2 4 2 4H5",
  trash: "M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13",
  map: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Zm0 0v14m6-12v14",
  shelf: "M4 4v16h16M8 8v9m4-13v13m4-8v8",
  chat: "M4 5h16v11H9l-5 4V5Z",
  people:
    "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-7 9c0-4 3-6 7-6s7 2 7 6M16 4.5a3.5 3.5 0 0 1 0 6.6M18 14.5c2.500.7 4 2.500 4 5.500",
  gear: "M12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM12 2v3m0 14v3M2 12h3m14 0h3M4.900 4.900 7 7m10 10 2.100 2.100M4.900 19.100 7 17M17 7l2.100-2.100",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 5 5",
  heart:
    "M12 20s-8-4.800-8-10.500C4 6.500 6 5 8 5c1.800 0 3.200 1 4 2.400C12.800 6 14.200 5 16 5c2 0 4 1.500 4 4.500C20 15.200 12 20 12 20Z",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4l2-2Zm4 4a2 2 0 0 0 4 0",
  back: "M5 12h15m-6-6 6 6-6 6",
  close: "M6 6l12 12M18 6 6 18",
  chevron: "M15 6l-6 6 6 6",
  access: "M12 3a1.6 1.6 0 1 0 0 3.2A1.6 1.6 0 0 0 12 3ZM5 8l7 1.5L19 8m-7 1.5V14m0 0-3 7m3-7 3 7",
  pencil: "M4 20h4L19 9l-4-4L4 16v4Zm9-13 4 4",
  copy: "M9 9h11v11H9V9Zm-4 6H4V4h11v1",
  eye: "M2 12s3.500-6 10-6 10 6 10 6-3.500 6-10 6S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  file: "M6 3h8l4 4v14H6V3Zm8 0v4h4",
  plus: "M12 5v14M5 12h14",
  mic: "M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm-6-4a6 6 0 0 0 12 0M12 17v4",
  camera: "M4 8h3l2-3h6l2 3h3v11H4V8Zm8 9a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7Z",
  chart: "M5 20v-7m7 7V4m7 16v-11",
  orders: "M6 3h9l4 4v14H6V3Zm3 9h7m-7 4h7",
  sound: "M4 9v6h4l5 4V5L8 9H4Zm12 0a4 4 0 0 1 0 6",
};

export function Icon({ name, size = 22, filled = false }: { name: string; size?: number; filled?: boolean }) {
  const flip = name === "back" || name === "chevron";
  return (
    <svg
      className={flip ? "icon flip" : "icon"}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
