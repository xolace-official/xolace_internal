/**
 * Sends a file from the phone to an address (Convex's upload link) and returns its answer. The
 * phone streams the file itself (`{ uri }`), so a big photo is never held in memory.
 */
export function uploadFile(url: string, uri: string, type: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const fail = () => reject(new Error("The upload didn't finish."));
    request.open("POST", url);
    request.setRequestHeader("Content-Type", type);
    request.timeout = 60_000;
    request.onload = () =>
      request.status >= 200 && request.status < 300 ? resolve(request.responseText) : fail();
    request.onerror = fail;
    request.ontimeout = fail;
    // React Native's own form of a body, which the browser types don't know.
    request.send({ uri } as unknown as XMLHttpRequestBodyInit);
  });
}
