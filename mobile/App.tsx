import "./src/polyfills";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import { parsePairUri, SIGNAL_EVENTS, type SignalPing } from "@localdrop/shared";
import { connectSignaling } from "./src/signaling";
import { startWebRTCAsInitiator } from "./src/webrtc";
import type { Socket } from "socket.io-client";

type Phase = "scan" | "manual" | "connected";

export default function App() {
  const [permission, requestPermission] = useCameraPermissions();
  const [phase, setPhase] = useState<Phase>("scan");
  const [manualUri, setManualUri] = useState("");
  const [iceState, setIceState] = useState("new");
  const [logs, setLogs] = useState<string[]>([]);
  const [paired, setPaired] = useState(false);

  const scannedRef = useRef(false);
  const socketRef = useRef<Socket | null>(null);
  const bridgeRef = useRef<{
    sendText: (t: string) => void;
    sendFile: (uri: string, name: string, mime: string) => Promise<void>;
    close: () => void;
  } | null>(null);

  const log = useCallback((msg: string) => {
    setLogs((prev) => [...prev.slice(-30), msg]);
  }, []);

  const pair = useCallback(
    async (uri: string) => {
      const parsed = parsePairUri(uri.trim());
      if (!parsed) {
        log("Invalid pair URI");
        return;
      }

      const { sessionId, key } = parsed;
      log(`Joining session ${sessionId.slice(0, 8)}…`);

      const socket = connectSignaling(sessionId);
      socketRef.current = socket;

      socket.on(SIGNAL_EVENTS.ROOM_JOINED, () => {
        log("Joined signaling room");
        socket.emit(SIGNAL_EVENTS.PING, {
          from: "mobile",
          message: "hello from phone",
        } satisfies SignalPing);
      });

      socket.on(SIGNAL_EVENTS.PONG, (payload: SignalPing) => {
        log(`Ping test: ${payload.message}`);
      });

      const bridge = await startWebRTCAsInitiator(socket, sessionId, key, {
        onIceState: setIceState,
        onConnected: () => {
          setPaired(true);
          log("P2P connected — signaling can drop");
          socket.disconnect();
        },
        onLog: log,
      });

      bridgeRef.current = bridge;
      setPhase("connected");
    },
    [log],
  );

  useEffect(() => {
    return () => {
      bridgeRef.current?.close();
      socketRef.current?.disconnect();
    };
  }, []);

  const sendClipboard = async () => {
    const text = await Clipboard.getStringAsync();
    if (!text) {
      log("Clipboard empty");
      return;
    }
    bridgeRef.current?.sendText(text);
    log(`Sent ${text.length} chars`);
  };

  const pickFile = async () => {
    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    await bridgeRef.current?.sendFile(
      asset.uri,
      asset.name,
      asset.mimeType ?? "application/octet-stream",
    );
  };

  if (!permission?.granted && phase === "scan") {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>Camera access is required to scan the QR code.</Text>
        <Pressable style={styles.button} onPress={requestPermission}>
          <Text style={styles.buttonText}>Grant permission</Text>
        </Pressable>
        <Pressable style={styles.link} onPress={() => setPhase("manual")}>
          <Text style={styles.linkText}>Enter pair URI manually</Text>
        </Pressable>
        <StatusBar style="light" />
      </View>
    );
  }

  if (phase === "scan") {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Scan PC QR</Text>
        <CameraView
          style={styles.camera}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={({ data }) => {
            if (scannedRef.current) return;
            if (data.startsWith("localdrop://")) {
              scannedRef.current = true;
              pair(data);
            }
          }}
        />
        <Pressable style={styles.link} onPress={() => setPhase("manual")}>
          <Text style={styles.linkText}>Manual URI entry</Text>
        </Pressable>
        <StatusBar style="light" />
      </View>
    );
  }

  if (phase === "manual") {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Pair manually</Text>
        <TextInput
          style={styles.input}
          placeholder="localdrop://pair?session=…&key=…"
          placeholderTextColor="#6b7280"
          value={manualUri}
          onChangeText={setManualUri}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Pressable style={styles.button} onPress={() => pair(manualUri)}>
          <Text style={styles.buttonText}>Connect</Text>
        </Pressable>
        <Pressable style={styles.link} onPress={() => setPhase("scan")}>
          <Text style={styles.linkText}>Back to scanner</Text>
        </Pressable>
        <StatusBar style="light" />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>LocalDrop Sender</Text>
      <Text style={styles.status}>ICE: {iceState}</Text>
      {!paired && <ActivityIndicator color="#6366f1" style={{ marginVertical: 12 }} />}

      <Pressable
        style={[styles.button, !paired && styles.buttonDisabled]}
        onPress={sendClipboard}
        disabled={!paired}
      >
        <Text style={styles.buttonText}>Send clipboard</Text>
      </Pressable>

      <Pressable
        style={[styles.button, !paired && styles.buttonDisabled]}
        onPress={pickFile}
        disabled={!paired}
      >
        <Text style={styles.buttonText}>Send file</Text>
      </Pressable>

      <View style={styles.logBox}>
        {logs.map((line, i) => (
          <Text key={i} style={styles.logLine}>
            {line}
          </Text>
        ))}
      </View>
      <StatusBar style="light" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: "#0f1117",
    padding: 20,
    paddingTop: 56,
  },
  center: {
    flex: 1,
    backgroundColor: "#0f1117",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  title: {
    color: "#e8eaed",
    fontSize: 22,
    fontWeight: "600",
    marginBottom: 12,
  },
  text: {
    color: "#9aa0a6",
    textAlign: "center",
    marginBottom: 16,
  },
  status: {
    color: "#a5b4fc",
    marginBottom: 16,
  },
  camera: {
    flex: 1,
    borderRadius: 12,
    overflow: "hidden",
    minHeight: 360,
  },
  input: {
    backgroundColor: "#1a1d27",
    borderColor: "#3d4458",
    borderWidth: 1,
    borderRadius: 8,
    color: "#e8eaed",
    padding: 12,
    marginBottom: 12,
  },
  button: {
    backgroundColor: "#6366f1",
    padding: 14,
    borderRadius: 8,
    alignItems: "center",
    marginBottom: 10,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: "#fff",
    fontWeight: "600",
  },
  link: {
    padding: 12,
    alignItems: "center",
  },
  linkText: {
    color: "#818cf8",
  },
  logBox: {
    marginTop: 20,
    padding: 12,
    backgroundColor: "#1a1d27",
    borderRadius: 8,
  },
  logLine: {
    color: "#9aa0a6",
    fontSize: 12,
    fontFamily: "monospace",
    marginBottom: 4,
  },
});
