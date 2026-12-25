// Fetches the 3D runner (runner.ts) the first time a 3D run starts, and not before: it makes its own WebGL
// view and starts downloading the models as soon as it runs.
type Runner = typeof import('./runner');

let loading: Promise<Runner> | undefined;

/**
 * On the web the runner is its own chunk. The phone build is one classic script (it opens from file://, where
 * import() doesn't work), and a runner packed into it would run at every launch, so there it is a second
 * classic script, assets/three3d.js (vite.config.ts), added to the page when it's needed.
 */
export function load3d(): Promise<Runner> {
  loading ??= import.meta.env.MODE === 'app' ? loadScript() : import('./runner');
  // a failed load isn't kept, so the next tap tries again
  loading.catch(() => { loading = undefined; });
  return loading;
}

function loadScript(): Promise<Runner> {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'assets/three3d.js';
    s.onload = () => {
      const m = (window as unknown as { FetchDash3D?: Runner }).FetchDash3D;
      if (m) resolve(m);
      else reject(new Error('The 3D runner did not start'));
    };
    s.onerror = () => reject(new Error('assets/three3d.js did not load'));
    document.head.appendChild(s);
  });
}
