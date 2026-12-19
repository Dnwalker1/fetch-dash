import * as Application from 'expo-application';
import { useKeepAwake } from 'expo-keep-awake';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import { type ComponentRef, type RefObject, useEffect, useRef, useState } from 'react';
import { BackHandler, Image, Keyboard, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { type EdgeInsets, initialWindowMetrics, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { adStatusScript, ads, type AdStatus } from './ads';
import { games } from './games';
import { getPlayerId, playerIdScript, type PlayerId } from './playerId';
import { prepareGame } from './prepareGame';
import { store, storeStatusScript, type StoreStatus } from './store';
import { stats } from './analytics';
import { sharer } from './share';
import { remote, remoteScript } from './remote';
import { nudges } from './nudges';
import { eventScript, events } from './events';

type ViewHandle = ComponentRef<typeof View>;

const BG = '#1d2b1f';
const LOGO = require('./assets/logo.webp');

type State =
  | { kind: 'loading'; done: number; total: number }
  | { kind: 'ready'; dir: string; player: PlayerId | null }
  | { kind: 'error'; message: string };

export default function App() {
  return (
    // (initialWindowMetrics: the safe area is known on the first frame, before the game loads)
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <Game />
    </SafeAreaProvider>
  );
}

/**
 * How much of the screen the on-screen keyboard covers. The app draws edge to
 * edge, so Android doesn't shrink it for the keyboard; without this the
 * keyboard sits on top of the hero card in landscape. Measured against the
 * app's own frame, so a phone that does shrink the app gets 0.
 */
function useKeyboardCover(root: RefObject<ViewHandle | null>): number {
  const [cover, setCover] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      const top = e.endCoordinates.screenY;
      if (!root.current) return setCover(e.endCoordinates.height);
      root.current.measureInWindow((_x, y, _w, h) => setCover(Math.max(0, Math.round(y + h - top))));
    });
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setCover(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [root]);
  return cover;
}

function Game() {
  useKeepAwake();
  const [state, setState] = useState<State>({ kind: 'loading', done: 0, total: 0 });
  const [attempt, setAttempt] = useState(0);
  // WebView's extra-props type is named (<object>) so its ref type-checks
  const web = useRef<WebView<object>>(null);
  const adStatus = useRef<AdStatus>({ privacy: false });
  const storeStatus = useRef<StoreStatus>({ ready: false, prices: {}, removeAds: false });
  const frame = useRef<ViewHandle>(null);
  const keyboard = useKeyboardCover(frame);
  const insets = useSafeAreaInsets();

  // Ads: Google's consent form (where required) shows over the loading
  // screen on first launch, then the first ad loads in the background.
  useEffect(() => {
    void ads.start();
    return ads.onStatus((s) => {
      adStatus.current = s;
      web.current?.injectJavaScript(adStatusScript(s));
    });
  }, []);

  // Game statistics and crash reports (analytics.ts; only in builds with the Firebase files)
  useEffect(() => {
    void stats.start();
  }, []);

  // Settings that change without a store update (remote.ts; Firebase Remote Config)
  useEffect(() => {
    void remote.start();
    return remote.onChange((v) => web.current?.injectJavaScript(remoteScript(v)));
  }, []);

  // Purchases (store.ts): prices, Remove ads and treat packs, ready before the game asks
  useEffect(() => {
    void store.start();
    return store.onStatus((s) => {
      storeStatus.current = s;
      ads.setNoAds(s.removeAds);
    });
  }, []);

  // Android's Back button (or back swipe): the game decides (src/back.ts). It
  // closes a card, steps back in the pet maker or pauses a run, and only on
  // the home or title screen asks to leave (an 'exit' message, below). Before
  // the game has loaded, Back works as usual.
  const ready = state.kind === 'ready';
  useEffect(() => {
    if (Platform.OS !== 'android' || !ready) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!web.current) return false;
      web.current.injectJavaScript(`window.__fdBack ? window.__fdBack() : window.ReactNativeWebView.postMessage('{"fd":"app","type":"exit"}'); true;`);
      return true;
    });
    return () => sub.remove();
  }, [ready]);

  // Friend races (src/race.ts): a link fetchdash://race#<code> opens the app and hands the race to the game
  const raceCode = useRef<string | undefined>(undefined);
  useEffect(() => {
    const take = (url: string | null | undefined) => {
      const code = raceFromUrl(url);
      if (!code) return;
      raceCode.current = code;
      web.current?.injectJavaScript(raceScript(code));
    };
    Linking.getInitialURL().then(take).catch(() => undefined);
    const sub = Linking.addEventListener('url', (e) => take(e.url));
    return () => sub.remove();
  }, []);

  // Seasonal events (events.ts): a new pack is fetched in the background once the game's folder is ready
  useEffect(() => {
    if (!ready) return;
    const off = events.onChange((s) => web.current?.injectJavaScript(eventScript(s)));
    void events.start();
    return off;
  }, [ready]);

  useEffect(() => {
    let live = true;
    setState({ kind: 'loading', done: 0, total: 0 });
    // The player ID (for the free hero portraits) is ready before the game starts.
    Promise.all([prepareGame((done, total) => live && setState({ kind: 'loading', done, total })), getPlayerId()])
      .then(([dir, player]) => {
        // a seasonal event pack already on the phone, for the first page load (events.ts)
        events.loadSaved(dir);
        if (live) setState({ kind: 'ready', dir: dir.uri, player });
      })
      .catch((e: unknown) => live && setState({ kind: 'error', message: String(e) }));
    return () => {
      live = false;
    };
  }, [attempt]);

  return (
    // The game fills the whole screen, under the camera cutout too (testers
    // on tall phones saw bars down the sides). The status and navigation bars
    // are hidden (a swipe from the edge brings them back for a moment), and
    // the game keeps its buttons clear of the cutout itself, from the safe
    // area it's given (safeAreaScript). The view is lifted above the keyboard
    // so the field being typed in stays in view.
    <View style={styles.root}>
      <StatusBar hidden />
      <NavigationBar hidden />
      <View ref={frame} style={[styles.root, keyboard ? { paddingBottom: keyboard } : null]}>
      {state.kind === 'ready' ? (
        <WebView<object>
          ref={web}
          style={styles.root}
          containerStyle={styles.root}
          source={{ uri: joinUri(state.dir, 'index.html') }}
          originWhitelist={['*']}
          // The game, its art and its saved progress are local files.
          allowFileAccess
          allowFileAccessFromFileURLs
          allowUniversalAccessFromFileURLs
          allowingReadAccessToURL={state.dir}
          javaScriptEnabled
          domStorageEnabled
          // The ID goodwookie.com counts free hero portraits against (playerId.ts).
          // Given twice, in case a phone skips the early one; the game reads it late.
          injectedJavaScriptBeforeContentLoaded={playerIdScript(state.player) + adStatusScript(adStatus.current) + storeStatusScript(storeStatus.current) + safeAreaScript(insets) + appInfoScript() + remoteScript(remote.values) + eventScript(events.current) + (raceCode.current ? raceScript(raceCode.current) : '')}
          injectedJavaScript={playerIdScript(state.player)}
          // The game says when the player is between runs (src/ads.ts); ads.ts
          // shows an ad if one is due, then tells the game to carry on. It also
          // sends its achievements and scores (src/awards.ts) for games.ts to
          // pass on to Play Games / Game Center.
          onMessage={(e) => {
            const reply = (js: string) => web.current?.injectJavaScript(js);
            ads.handle(e.nativeEvent.data, reply);
            games.handle(e.nativeEvent.data, reply);
            store.handle(e.nativeEvent.data, reply);
            stats.handle(e.nativeEvent.data);
            sharer.handle(e.nativeEvent.data, reply);
            remote.handle(e.nativeEvent.data, reply);
            nudges.handle(e.nativeEvent.data, reply);
            if (e.nativeEvent.data === '{"fd":"app","type":"exit"}') BackHandler.exitApp();
          }}
          // Sound effects start on the first tap without asking.
          mediaPlaybackRequiresUserAction={false}
          allowsInlineMediaPlayback
          // A game, not a page: no scrolling, bouncing, zooming or long-press menus.
          scrollEnabled={false}
          bounces={false}
          overScrollMode="never"
          setBuiltInZoomControls={false}
          textInteractionEnabled={false}
          allowsLinkPreview={false}
          setSupportMultipleWindows={false}
          // Web links (like the Design Your Pet shop) open in the phone's
          // browser, and the feedback link in its mail app.
          onShouldStartLoadWithRequest={(req) => {
            if (/^(https?|mailto):/i.test(req.url)) {
              // (no mail app set up: nothing happens rather than a crash)
              Linking.openURL(req.url).catch(() => undefined);
              return false;
            }
            return true;
          }}
          webviewDebuggingEnabled={__DEV__}
        />
      ) : (
        <View style={styles.center}>
          <Image source={LOGO} style={styles.logo} resizeMode="contain" accessibilityLabel="Fetch Dash" />
          {state.kind === 'loading' ? (
            <Text style={styles.note}>
              Getting the trail ready{state.total ? ` (${Math.round((100 * state.done) / state.total)}%)` : '…'}
            </Text>
          ) : (
            <>
              <Text style={styles.note}>The game couldn't start.</Text>
              <Pressable style={styles.button} onPress={() => setAttempt((n) => n + 1)}>
                <Text style={styles.buttonText}>Try again</Text>
              </Pressable>
              {__DEV__ && <Text style={styles.debug}>{state.message}</Text>}
            </>
          )}
        </View>
      )}
      </View>
    </View>
  );
}

/** The screen's safe area (camera cutout, rounded corners) for the game, in page px (src/config.ts SAFE_X). */
function safeAreaScript(i: EdgeInsets): string {
  const r = (n: number) => Math.round(n);
  return `window.__fdSafeArea = ${JSON.stringify({ left: r(i.left), right: r(i.right), top: r(i.top), bottom: r(i.bottom) })}; true;`;
}

/** The app's version and the phone's system, for the game's feedback email (src/ui/feedback.ts). */
function appInfoScript(): string {
  const info = {
    version: Application.nativeApplicationVersion ?? '',
    build: Application.nativeBuildVersion ?? '',
    os: `${Platform.OS === 'ios' ? 'iOS' : 'Android'} ${Platform.Version}`,
    /** this build can open the share sheet for a picture (share.ts) */
    share: true,
    /** and for a message with a link, a friend race (share.ts) */
    shareText: true,
    /** this build has store ratings and reminders (nudges.ts) */
    nudges: true,
  };
  return `window.__fdApp = ${JSON.stringify(info)}; true;`;
}

/** The race code in a link to the app (fetchdash://race#<code>, or the web page's https link). */
function raceFromUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  const m = /^(?:fetchdash:\/\/race|https:\/\/apps\.goodwookie\.com\/race)\/?(?:[#?](?:c=)?)([A-Za-z0-9_-]{20,80})$/.exec(url.trim());
  return m?.[1];
}

/** Hands a race to the game, or leaves it where the game looks when it starts. */
function raceScript(code: string): string {
  const c = JSON.stringify(code);
  return `window.__fetchDashRace ? window.__fetchDashRace.open(${c}) : (window.__fdRaceCode = ${c}); true;`;
}

function joinUri(dir: string, name: string) {
  return dir.endsWith('/') ? dir + name : `${dir}/${name}`;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  // Same size as the splash screen's logo on iOS, so the hand-over doesn't jump
  logo: { width: 360, maxWidth: '80%', aspectRatio: 2400 / 702, height: undefined, marginBottom: 16 },
  note: { color: '#d9c8a2', fontSize: 18 },
  button: { marginTop: 16, backgroundColor: '#c79a3e', borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10 },
  buttonText: { color: '#16202a', fontSize: 18, fontWeight: 'bold' },
  debug: { color: '#a85433', marginTop: 12, fontSize: 12, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
});
