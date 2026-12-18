import { pins, type inventory } from "../arduino-tools/cli";

export async function resolveDht(
  list: () => Promise<ReturnType<typeof inventory>>,
  install: (pin: string) => Promise<boolean>,
) {
  let libraries = await list();
  for (const pin of pins.slice(1)) {
    const [name, version] = pin.split("@");
    const match = libraries.find((l) => l.name === name);
    if (match?.version === version) continue;
    if (match) throw Error("Check installed version first");
    if (!(await install(pin))) return false;
    libraries = await list();
    if (!libraries.some((l) => l.name === name && l.version === version))
      throw Error("Install failed");
  }
  return true;
}
