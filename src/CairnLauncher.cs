// Cairn launcher. Serves app\ on 127.0.0.1, saves state to %LOCALAPPDATA%\CairnPlanner\state.json
// and fetches delayed quotes.
// Written for the .NET Framework 4.x csc.exe that ships with Windows (C# 5): no string interpolation, no "?.".
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

namespace CairnLauncher
{
    internal class CachedQuote
    {
        public string Symbol;
        public double Price;
        public double Open;
        public long MarketTime;
        public string Name;
        public string Exchange;
        public string QuoteType;
        public string Currency;
        public string Source;
        public DateTime FetchedUtc;
    }

    internal class CachedSearch
    {
        public string Json;
        public DateTime FetchedUtc;
    }

    static class Program
    {
        private static readonly object CacheLock = new object();
        private static readonly Dictionary<string, CachedQuote> QuoteCache =
            new Dictionary<string, CachedQuote>(StringComparer.OrdinalIgnoreCase);
        private static readonly Dictionary<string, CachedSearch> SearchCache =
            new Dictionary<string, CachedSearch>(StringComparer.OrdinalIgnoreCase);

        private static readonly object StateFileLock = new object();
        private static string _appDir;
        private static string _htmlPath;
        private static string _dataDir;
        private static string _statePath;
        private static int _listenPort = 0;
        private static volatile TcpListener _listener;
        private static long _lastHeartbeatTicks = DateTime.UtcNow.Ticks;
        private static volatile bool _running = true;
        private static volatile bool _byeReceived = false;
        private const int MaxStateBodyBytes = 5 * 1024 * 1024;
        private static readonly Version AppVersion = typeof(Program).Assembly.GetName().Version;

        [STAThread]
        static void Main()
        {
            try { ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072; } catch { }
            ServicePointManager.DefaultConnectionLimit = 24;

            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            _appDir = Path.GetFullPath(Path.Combine(baseDir, "app"));
            _htmlPath = Path.Combine(_appDir, "Cairn.html");
            _dataDir = DataDir(false);

            if (!File.Exists(_htmlPath))
            {
                MessageBox.Show(
                    "Could not find app\\Cairn.html in:\n" + baseDir +
                    "\n\nKeep Cairn.exe in the unzipped Cairn folder, next to its app folder.",
                    "Cairn",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
                return;
            }

            // One Cairn at a time: two copies would both write state.json and the last one would win. A running copy
            // of this version or a newer one is reused. An older one is stopped, so an update opens the new app.
            Version runningVersion;
            string running = FindRunningInstance(out runningVersion);
            if (running != null && ((runningVersion != null && runningVersion >= AppVersion) || !StopOlderInstance(running)))
            {
                LaunchBrowser(running);
                return;
            }

            int port;
            TcpListener listener = StartLoopbackListener(out port);
            if (listener == null)
            {
                LaunchBrowser(new Uri(_htmlPath).AbsoluteUri);
                return;
            }

            // No other Cairn is running now, so nothing else is writing to the folder.
            _dataDir = DataDir(true);
            _statePath = Path.Combine(_dataDir, "state.json");

            _listenPort = port;
            _listener = listener;
            string appUrl = "http://127.0.0.1:" + port.ToString(CultureInfo.InvariantCulture) + "/";

            Thread serverThread = new Thread(delegate() { ServeLoop(listener); });
            serverThread.IsBackground = true;
            serverThread.Start();

            LaunchBrowser(appUrl);

            DateTime startedUtc = DateTime.UtcNow;
            while (_running)
            {
                Thread.Sleep(2000);
                double sinceStart = (DateTime.UtcNow - startedUtc).TotalSeconds;
                long lastTicks = Interlocked.Read(ref _lastHeartbeatTicks);
                double sinceBeat = (DateTime.UtcNow - new DateTime(lastTicks, DateTimeKind.Utc)).TotalSeconds;

                // A closed window sends "bye". Wait long enough for another open window's 15 s heartbeat
                // (or a reloaded page's ping) to cancel it before exiting.
                if (_byeReceived && sinceBeat > 20) break;
                // Heartbeats arrive every 15 s; allow generous slack for a minimized or sleeping window.
                if (sinceStart > 35 && sinceBeat > 120) break;
            }

            _running = false;
            try { listener.Stop(); } catch { }
        }

        // Where the saves and the window's browser profile are. Cairn had another name until v24.6 and its folder still has it;
        // this is the only place here that knows it (app\engine\oldname.ts moves what a browser holds). The whole folder is
        // renamed in one step, so there is never a second copy, and nothing is lost if that can't be done: Windows refuses while a
        // window of the older Cairn has files open in it, and then the folder is used as it is until a later start can rename it.
        private static string DataDir(bool rename)
        {
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string dir = Path.Combine(local, "CairnPlanner"), old = Path.Combine(local, "ClarityDesktop");
            if (Directory.Exists(dir) || !Directory.Exists(old)) return dir;
            if (rename)
            {
                try { Directory.Move(old, dir); return dir; }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
            return Directory.Exists(dir) ? dir : old;
        }

        private static TcpListener StartLoopbackListener(out int port)
        {
            int[] preferredPorts = new int[] { 47831, 47832, 0 };
            foreach (int p in preferredPorts)
            {
                try
                {
                    TcpListener tcp = new TcpListener(IPAddress.Loopback, p);
                    tcp.Start();
                    port = ((IPEndPoint)tcp.LocalEndpoint).Port;
                    return tcp;
                }
                catch { }
            }
            port = 0;
            return null;
        }

        // The Cairn answering on one of its ports, with the version it reports (null for copies before 22.2).
        private static string FindRunningInstance(out Version version)
        {
            version = null;
            int[] ports = new int[] { 47831, 47832 };
            foreach (int p in ports)
            {
                string url = "http://127.0.0.1:" + p.ToString(CultureInfo.InvariantCulture) + "/";
                string body = Ping(url);
                if (body == null || body.IndexOf("\"stateApi\":true", StringComparison.Ordinal) < 0) continue;   // every version answers this
                Match m = Regex.Match(body, "\"appVersion\":\"([0-9.]+)\"");
                if (m.Success) { try { version = new Version(m.Groups[1].Value); } catch { } }
                return url;
            }
            return null;
        }

        private static string Ping(string url)
        {
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url + "api/ping");
                req.Proxy = null;
                req.Timeout = 800;
                req.ReadWriteTimeout = 800;
                using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                using (StreamReader sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
                {
                    return sr.ReadToEnd();
                }
            }
            catch { return null; }
        }

        // Stops an older running copy so this one can take its port. Copies from 22.2 on quit when asked; older ones
        // can't be asked, so their process is ended (state.json is written to a temporary file and swapped in, so
        // that can't leave half a save). A copy as new as this one is never ended. True once the old copy is gone.
        private static bool StopOlderInstance(string url)
        {
            bool asked = false;
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url + "api/quit");
                req.Method = "POST";
                req.Proxy = null;
                req.Timeout = 1500;
                req.ReadWriteTimeout = 1500;
                req.ContentLength = 0;
                req.Headers["X-Cairn-Quit"] = "1";
                using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse()) { asked = resp.StatusCode == HttpStatusCode.OK; }
            }
            catch { }
            if (asked && WaitUntilGone(url, 6000)) return true;

            Process self = Process.GetCurrentProcess();
            foreach (Process p in Process.GetProcessesByName(self.ProcessName))
            {
                try
                {
                    if (p.Id == self.Id) continue;
                    Version v = null;
                    try { v = new Version(p.MainModule.FileVersionInfo.FileVersion); } catch { }
                    if (v != null && v >= AppVersion) continue;
                    p.Kill();
                    p.WaitForExit(3000);
                }
                catch { }
                finally { p.Dispose(); }
            }
            return WaitUntilGone(url, 5000);
        }

        private static bool WaitUntilGone(string url, int ms)
        {
            DateTime until = DateTime.UtcNow.AddMilliseconds(ms);
            while (DateTime.UtcNow < until)
            {
                if (Ping(url) == null) return true;
                Thread.Sleep(250);
            }
            return Ping(url) == null;
        }

        private static void LaunchBrowser(string targetUrl)
        {
            string profileDir = Path.Combine(_dataDir, "Profile");
            Directory.CreateDirectory(profileDir);

            string[] browserCandidates = new string[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Google\Chrome\Application\chrome.exe")
            };

            foreach (string browser in browserCandidates)
            {
                if (File.Exists(browser))
                {
                    ProcessStartInfo psi = new ProcessStartInfo();
                    psi.FileName = browser;
                    psi.Arguments = "--app=\"" + targetUrl + "\" --user-data-dir=\"" + profileDir + "\" --window-size=1320,880 --disable-features=TranslateUI --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows";
                    psi.UseShellExecute = false;
                    try
                    {
                        Process.Start(psi);
                        return;
                    }
                    catch { }
                }
            }

            try
            {
                ProcessStartInfo fallback = new ProcessStartInfo();
                fallback.FileName = targetUrl;
                fallback.UseShellExecute = true;
                Process.Start(fallback);
            }
            catch
            {
                MessageBox.Show(
                    "Cairn is running but could not open a browser.\n\nOpen this address in Edge or Chrome:\n" + targetUrl,
                    "Cairn",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information
                );
            }
        }

        private static void ServeLoop(TcpListener listener)
        {
            while (_running)
            {
                try
                {
                    TcpClient client = listener.AcceptTcpClient();
                    ThreadPool.QueueUserWorkItem(delegate(object state) { HandleClient((TcpClient)state); }, client);
                }
                catch
                {
                    if (!_running) break;
                }
            }
        }

        private static void HandleClient(TcpClient client)
        {
            using (client)
            {
                try
                {
                    client.ReceiveTimeout = 5000;
                    client.SendTimeout = 15000;
                    using (NetworkStream stream = client.GetStream())
                    {
                        string method;
                        string rawUrl;
                        Dictionary<string, string> headers;
                        byte[] bodyBytes;

                        if (!ReadHttpRequest(stream, out method, out rawUrl, out headers, out bodyBytes))
                        {
                            return;
                        }

                        int qIdx = rawUrl.IndexOf('?');
                        string path = qIdx >= 0 ? rawUrl.Substring(0, qIdx) : rawUrl;
                        string query = qIdx >= 0 ? rawUrl.Substring(qIdx + 1) : "";

                        if (path == "/" || path == "/index.html")
                        {
                            TouchHeartbeat();
                            ServeStaticFile(stream, _htmlPath, "text/html; charset=utf-8");
                        }
                        else if (path == "/api/ping")
                        {
                            TouchHeartbeat();
                            _byeReceived = false;   // a reloaded page pings first; don't let its "bye" close the app
                            WriteJson(stream, "{\"ok\":true,\"bridge\":\"cairn\",\"version\":\"13\",\"appVersion\":\"" + AppVersion.ToString() + "\",\"folder\":\"" + Path.GetFileName(_dataDir) + "\",\"singleQuote\":true,\"search\":true,\"stateApi\":true,\"lock\":\"" + LockOnDisk() + "\"}");
                        }
                        else if (path == "/api/heartbeat")
                        {
                            TouchHeartbeat();
                            _byeReceived = false;
                            WriteJson(stream, "{\"ok\":true,\"appVersion\":\"" + AppVersion.ToString() + "\",\"lock\":\"" + LockOnDisk() + "\"}");
                        }
                        else if (path == "/api/quit" && method == "POST" && headers.ContainsKey("X-Cairn-Quit") && IsAllowedStateRequest(headers))
                        {
                            // A newer Cairn.exe asks this copy to step aside (a custom header, so no web page can).
                            WriteJson(stream, "{\"ok\":true}");
                            _running = false;
                            TcpListener l = _listener;
                            if (l != null) { try { l.Stop(); } catch { } }
                        }
                        else if (path == "/api/bye")
                        {
                            _byeReceived = true;
                            WriteJson(stream, "{\"ok\":true}");
                        }
                        else if (path == "/api/state")
                        {
                            TouchHeartbeat();
                            HandleStateEndpoint(stream, method, headers, bodyBytes);
                        }
                        else if (path == "/api/locked")
                        {
                            TouchHeartbeat();
                            HandleLockedEndpoint(stream, method, headers);
                        }
                        else if (path == "/api/quote")
                        {
                            TouchHeartbeat();
                            string sym = GetQueryParam(query, "symbol");
                            bool noCache = GetQueryParam(query, "nocache") == "1";
                            WriteJson(stream, FetchSingleQuoteJson(sym, noCache));
                        }
                        else if (path == "/api/quotes")
                        {
                            TouchHeartbeat();
                            string symbolsParam = GetQueryParam(query, "symbols");
                            bool noCache = GetQueryParam(query, "nocache") == "1";
                            WriteJson(stream, FetchQuotesJson(symbolsParam, noCache));
                        }
                        else if (path == "/api/search")
                        {
                            TouchHeartbeat();
                            string qParam = GetQueryParam(query, "q");
                            WriteJson(stream, FetchSearchJson(qParam));
                        }
                        else if (TryServeAppAsset(stream, path))
                        {
                            TouchHeartbeat();
                        }
                        else
                        {
                            WriteResponse(stream, "404 Not Found", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("Not found"), false);
                        }
                    }
                }
                catch { }
            }
        }

        private static bool ReadHttpRequest(
            NetworkStream stream,
            out string method,
            out string rawUrl,
            out Dictionary<string, string> headers,
            out byte[] bodyBytes)
        {
            method = "";
            rawUrl = "";
            headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            bodyBytes = new byte[0];

            const int maxHeaderBytes = 65536;
            using (MemoryStream ms = new MemoryStream())
            {
                byte[] chunk = new byte[4096];
                int headerEnd = -1;
                while (ms.Length < maxHeaderBytes)
                {
                    int read = stream.Read(chunk, 0, chunk.Length);
                    if (read <= 0) break;
                    ms.Write(chunk, 0, read);
                    byte[] buf = ms.GetBuffer();
                    int len = (int)ms.Length;
                    headerEnd = FindHeaderEnd(buf, len);
                    if (headerEnd >= 0) break;
                }

                if (headerEnd < 0) return false;

                byte[] all = ms.ToArray();
                string headerText = Encoding.ASCII.GetString(all, 0, headerEnd);
                string[] lines = headerText.Split(new string[] { "\r\n" }, StringSplitOptions.None);
                if (lines.Length == 0 || string.IsNullOrEmpty(lines[0])) return false;

                string[] reqParts = lines[0].Split(' ');
                if (reqParts.Length < 2) return false;
                method = reqParts[0].Trim().ToUpperInvariant();
                rawUrl = reqParts[1].Trim();

                for (int i = 1; i < lines.Length; i++)
                {
                    int colon = lines[i].IndexOf(':');
                    if (colon <= 0) continue;
                    string k = lines[i].Substring(0, colon).Trim();
                    string v = lines[i].Substring(colon + 1).Trim();
                    headers[k] = v;
                }

                int contentLength = 0;
                string clStr;
                if (headers.TryGetValue("Content-Length", out clStr))
                {
                    int.TryParse(clStr, NumberStyles.Integer, CultureInfo.InvariantCulture, out contentLength);
                }

                if (contentLength < 0 || contentLength > MaxStateBodyBytes)
                {
                    return false;
                }

                if (contentLength > 0)
                {
                    int bodyStart = headerEnd + 4;
                    int already = all.Length - bodyStart;
                    if (already < 0) already = 0;

                    bodyBytes = new byte[contentLength];
                    int copied = Math.Min(already, contentLength);
                    if (copied > 0)
                    {
                        Buffer.BlockCopy(all, bodyStart, bodyBytes, 0, copied);
                    }

                    int offset = copied;
                    while (offset < contentLength)
                    {
                        int n = stream.Read(bodyBytes, offset, contentLength - offset);
                        if (n <= 0) break;
                        offset += n;
                    }
                    if (offset < contentLength) return false;
                }

                return true;
            }
        }

        private static int FindHeaderEnd(byte[] buf, int len)
        {
            for (int i = 0; i <= len - 4; i++)
            {
                if (buf[i] == 13 && buf[i + 1] == 10 && buf[i + 2] == 13 && buf[i + 3] == 10)
                {
                    return i;
                }
            }
            return -1;
        }

        private static bool IsAllowedStateRequest(Dictionary<string, string> headers)
        {
            string expectedHost = "127.0.0.1:" + _listenPort.ToString(CultureInfo.InvariantCulture);
            string expectedOrigin = "http://" + expectedHost;

            string hostHeader;
            if (!headers.TryGetValue("Host", out hostHeader)) return false;
            if (!string.Equals(hostHeader.Trim(), expectedHost, StringComparison.OrdinalIgnoreCase))
            {
                return false;
            }

            string originHeader;
            if (headers.TryGetValue("Origin", out originHeader) && !string.IsNullOrEmpty(originHeader))
            {
                if (!string.Equals(originHeader.Trim(), expectedOrigin, StringComparison.OrdinalIgnoreCase))
                {
                    return false;
                }
            }

            string fetchSite;
            if (headers.TryGetValue("Sec-Fetch-Site", out fetchSite) && !string.IsNullOrEmpty(fetchSite))
            {
                string fs = fetchSite.Trim();
                if (!string.Equals(fs, "same-origin", StringComparison.OrdinalIgnoreCase) &&
                    !string.Equals(fs, "none", StringComparison.OrdinalIgnoreCase))
                {
                    return false;
                }
            }

            return true;
        }

        private static void HandleStateEndpoint(
            NetworkStream stream,
            string method,
            Dictionary<string, string> headers,
            byte[] bodyBytes)
        {
            if (!IsAllowedStateRequest(headers))
            {
                WriteResponse(
                    stream,
                    "403 Forbidden",
                    "application/json; charset=utf-8",
                    Encoding.UTF8.GetBytes("{\"ok\":false,\"error\":\"forbidden\"}"),
                    false
                );
                return;
            }

            if (method == "GET")
            {
                lock (StateFileLock)
                {
                    if (!File.Exists(_statePath))
                    {
                        WriteResponse(
                            stream,
                            "404 Not Found",
                            "application/json; charset=utf-8",
                            Encoding.UTF8.GetBytes("{\"ok\":false,\"error\":\"not_found\"}"),
                            false
                        );
                        return;
                    }
                    byte[] data = File.ReadAllBytes(_statePath);
                    WriteResponse(stream, "200 OK", "application/json; charset=utf-8", data, false);
                }
                return;
            }

            if (method == "PUT")
            {
                string bodyText = Encoding.UTF8.GetString(bodyBytes).Trim();
                if (bodyText.Length < 2 || !bodyText.StartsWith("{") || !bodyText.EndsWith("}"))
                {
                    WriteResponse(
                        stream,
                        "400 Bad Request",
                        "application/json; charset=utf-8",
                        Encoding.UTF8.GetBytes("{\"ok\":false,\"error\":\"invalid_json\"}"),
                        false
                    );
                    return;
                }

                lock (StateFileLock)
                {
                    if (IsBehind(bodyText))
                    {
                        WriteResponse(
                            stream,
                            "409 Conflict",
                            "application/json; charset=utf-8",
                            Encoding.UTF8.GetBytes("{\"ok\":false,\"error\":\"lock_changed\"}"),
                            false
                        );
                        return;
                    }
                    string dir = Path.GetDirectoryName(_statePath);
                    if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
                    string tmp = _statePath + ".tmp";
                    string bak = _statePath + ".bak";
                    File.WriteAllText(tmp, bodyText, new UTF8Encoding(false));
                    if (File.Exists(_statePath))
                    {
                        try
                        {
                            File.Replace(tmp, _statePath, bak);
                        }
                        catch (IOException)
                        {
                            // File.Replace can fail when another program (for example a sync or antivirus tool)
                            // has state.json open. Fall back to a plain overwrite, and keep the save before it the
                            // same way: turning on the password lock relies on that copy being replaced too.
                            try { File.Copy(_statePath, bak, true); } catch (IOException) { }
                            File.Copy(tmp, _statePath, true);
                            File.Delete(tmp);
                        }
                    }
                    else
                    {
                        File.Move(tmp, _statePath);
                    }
                    KeepLockedCopy(bodyText);
                }

                WriteResponse(
                    stream,
                    "200 OK",
                    "application/json; charset=utf-8",
                    Encoding.UTF8.GetBytes("{\"ok\":true}"),
                    false
                );
                return;
            }

            WriteResponse(
                stream,
                "405 Method Not Allowed",
                "application/json; charset=utf-8",
                Encoding.UTF8.GetBytes("{\"ok\":false,\"error\":\"method_not_allowed\"}"),
                false
            );
        }

        // The password lock a save is under, by the salt near its start (app\src\core\lock.js), or "" when it's readable.
        private static string LockOf(string saved)
        {
            int at = saved.IndexOf("\"cairnLock\"", StringComparison.Ordinal);
            if (at < 0 || at > 40) return "";
            at = saved.IndexOf("\"salt\":\"", at, StringComparison.Ordinal);
            int end = at < 0 ? -1 : saved.IndexOf('"', at + 8);
            return end < 0 ? "" : saved.Substring(at + 8, end - at - 8);
        }

        // Every save lists the locks that were turned off or replaced on purpose. Quotes inside someone's own text are
        // escaped, so this can't be found anywhere else in it.
        private static bool Ended(string lockId, string saved)
        {
            int at = saved.IndexOf("\"pastLocks\":[", StringComparison.Ordinal);
            int end = at < 0 ? -1 : saved.IndexOf(']', at);
            return end >= 0 && saved.IndexOf("\"" + lockId + "\"", at, end - at, StringComparison.Ordinal) >= 0;
        }

        // True for a save from a window that missed a change to the lock, made in another browser. Taking it would undo the
        // lock, or bring back an old password, so the page is told to load again instead.
        private static bool IsBehind(string bodyText)
        {
            string mine = LockOf(bodyText);
            foreach (string path in new[] { _statePath, LockedPath() })
            {
                if (!File.Exists(path)) continue;
                string had = File.ReadAllText(path), its = LockOf(had);
                if (its != "" && its != mine && !Ended(its, bodyText)) return true;
                if (mine != "" && Ended(mine, had)) return true;
            }
            return false;
        }

        private static string LockOnDisk()
        {
            lock (StateFileLock)
            {
                foreach (string path in new[] { _statePath, LockedPath() })
                {
                    try
                    {
                        if (!File.Exists(path)) continue;
                        char[] head = new char[400];
                        using (StreamReader r = new StreamReader(path)) { string its = LockOf(new string(head, 0, r.ReadBlock(head, 0, head.Length))); if (its != "") return its; }
                    }
                    catch (IOException) { }
                    catch (UnauthorizedAccessException) { }
                }
            }
            return "";
        }

        private static string LockedPath()
        {
            return Path.Combine(Path.GetDirectoryName(_statePath), "state.locked.json");
        }

        // A second copy of the locked save, in a file no Cairn from before the lock knows about. Such a copy finds nothing
        // it can read in state.json, starts fresh and saves over it, and this is what the numbers come back from.
        // It goes once a readable save is taken, which has to list that lock as ended.
        private static void KeepLockedCopy(string bodyText)
        {
            try
            {
                string path = LockedPath(), tmp = path + ".tmp";
                if (LockOf(bodyText) == "") { File.Delete(path); return; }
                File.WriteAllText(tmp, bodyText, new UTF8Encoding(false));
                File.Copy(tmp, path, true);
                File.Delete(tmp);
            }
            catch (IOException) { }                    // state.json is written, and the next save tries again
            catch (UnauthorizedAccessException) { }
        }

        private static void HandleLockedEndpoint(NetworkStream stream, string method, Dictionary<string, string> headers)
        {
            string status = "200 OK";
            byte[] body = Encoding.UTF8.GetBytes("{\"ok\":false}");     // no locked copy, which is the usual case
            if (!IsAllowedStateRequest(headers))
            {
                status = "403 Forbidden";
                body = Encoding.UTF8.GetBytes("{\"ok\":false,\"error\":\"forbidden\"}");
            }
            else if (method == "GET")
            {
                lock (StateFileLock) { if (File.Exists(LockedPath())) body = File.ReadAllBytes(LockedPath()); }
            }
            else status = "405 Method Not Allowed";
            WriteResponse(stream, status, "application/json; charset=utf-8", body, false);
        }

        private static bool TryServeAppAsset(NetworkStream stream, string requestPath)
        {
            if (string.IsNullOrEmpty(requestPath) || requestPath.Contains("..")) return false;
            string rel = Uri.UnescapeDataString(requestPath.TrimStart('/')).Replace('/', Path.DirectorySeparatorChar);
            if (rel.StartsWith("app" + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
                rel = rel.Substring(4);
            string fullPath = Path.GetFullPath(Path.Combine(_appDir, rel));
            string appPrefix = _appDir.EndsWith(Path.DirectorySeparatorChar.ToString()) ? _appDir : _appDir + Path.DirectorySeparatorChar;
            if (!fullPath.StartsWith(appPrefix, StringComparison.OrdinalIgnoreCase)) return false;
            if (!File.Exists(fullPath)) return false;

            string ext = Path.GetExtension(fullPath).ToLowerInvariant();
            string mime = "application/octet-stream";
            if (ext == ".js") mime = "application/javascript; charset=utf-8";
            else if (ext == ".css") mime = "text/css; charset=utf-8";
            else if (ext == ".html") mime = "text/html; charset=utf-8";
            else if (ext == ".svg") mime = "image/svg+xml";
            else if (ext == ".json") mime = "application/json; charset=utf-8";
            else if (ext == ".ico") mime = "image/x-icon";
            else if (ext == ".png") mime = "image/png";
            else if (ext == ".woff2") mime = "font/woff2";

            ServeStaticFile(stream, fullPath, mime);
            return true;
        }

        private static void ServeStaticFile(NetworkStream stream, string filePath, string contentType)
        {
            byte[] bytes = File.ReadAllBytes(filePath);
            WriteResponse(stream, "200 OK", contentType, bytes);
        }

        private static void TouchHeartbeat()
        {
            Interlocked.Exchange(ref _lastHeartbeatTicks, DateTime.UtcNow.Ticks);
        }

        private static string GetQueryParam(string query, string key)
        {
            if (string.IsNullOrEmpty(query)) return "";
            string[] pairs = query.Split('&');
            foreach (string pair in pairs)
            {
                int eq = pair.IndexOf('=');
                if (eq > 0 && pair.Substring(0, eq).Equals(key, StringComparison.OrdinalIgnoreCase))
                    return Uri.UnescapeDataString(pair.Substring(eq + 1).Replace('+', ' '));
            }
            return "";
        }

        private static string CleanSymbol(string raw)
        {
            if (string.IsNullOrEmpty(raw)) return "";
            string s = Regex.Replace(raw.Trim().ToUpperInvariant(), @"[^A-Z0-9\.\-\^\=]", "");
            return s.Length > 15 ? s.Substring(0, 15) : s;
        }

        private static string JsonEscape(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            StringBuilder sb = new StringBuilder(s.Length + 8);
            for (int i = 0; i < s.Length; i++)
            {
                char c = s[i];
                if (c == '\\') sb.Append("\\\\");
                else if (c == '"') sb.Append("\\\"");
                else if (c == '\r') sb.Append("\\r");
                else if (c == '\n') sb.Append("\\n");
                else if (c == '\t') sb.Append("\\t");
                else if (c >= 32) sb.Append(c);
            }
            return sb.ToString();
        }

        private static void AppendQuoteJson(StringBuilder sb, CachedQuote q)
        {
            double chg = Math.Round(q.Price - q.Open, 4);
            double chgPct = q.Open > 0 ? Math.Round((chg / q.Open) * 100.0, 2) : 0;
            sb.Append("{");
            sb.Append("\"symbol\":\"").Append(JsonEscape(q.Symbol ?? "")).Append("\",");
            sb.Append("\"price\":").Append(q.Price.ToString("F2", CultureInfo.InvariantCulture)).Append(",");
            sb.Append("\"open\":").Append(q.Open.ToString("F2", CultureInfo.InvariantCulture)).Append(",");
            sb.Append("\"change\":").Append(chg.ToString("F2", CultureInfo.InvariantCulture)).Append(",");
            sb.Append("\"changePct\":").Append(chgPct.ToString("F2", CultureInfo.InvariantCulture)).Append(",");
            sb.Append("\"marketTime\":").Append(q.MarketTime.ToString(CultureInfo.InvariantCulture)).Append(",");
            sb.Append("\"name\":\"").Append(JsonEscape(q.Name ?? q.Symbol ?? "")).Append("\",");
            sb.Append("\"exchange\":\"").Append(JsonEscape(q.Exchange ?? "")).Append("\",");
            sb.Append("\"type\":\"").Append(JsonEscape(q.QuoteType ?? "")).Append("\",");
            sb.Append("\"currency\":\"").Append(JsonEscape(q.Currency ?? "USD")).Append("\",");
            sb.Append("\"source\":\"").Append(JsonEscape(q.Source ?? "Delayed")).Append("\"");
            sb.Append("}");
        }

        private static CachedQuote GetOrFetchQuote(string sym, bool noCache)
        {
            if (string.IsNullOrEmpty(sym)) return null;
            if (!noCache)
            {
                lock (CacheLock)
                {
                    CachedQuote cached;
                    if (QuoteCache.TryGetValue(sym, out cached) &&
                        (DateTime.UtcNow - cached.FetchedUtc).TotalSeconds < 45)
                    {
                        return cached;
                    }
                }
            }

            CachedQuote q = FetchYahooQuote(sym);
            if (q == null) q = FetchNasdaqQuote(sym);
            if (q == null) q = FetchStooqQuote(sym);

            if (q != null)
            {
                q.Symbol = sym;
                lock (CacheLock)
                {
                    QuoteCache[sym] = q;
                }
            }
            return q;
        }

        private static string FetchSingleQuoteJson(string rawSym, bool noCache)
        {
            string sym = CleanSymbol(rawSym);
            if (string.IsNullOrEmpty(sym))
                return "{\"ok\":false,\"error\":\"Empty symbol\"}";

            CachedQuote q = GetOrFetchQuote(sym, noCache);
            if (q == null)
                return "{\"ok\":false,\"symbol\":\"" + JsonEscape(sym) + "\",\"error\":\"Quote unavailable\"}";

            StringBuilder sb = new StringBuilder();
            sb.Append("{\"ok\":true,\"asOf\":\"").Append(DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ", CultureInfo.InvariantCulture)).Append("\",\"quote\":");
            AppendQuoteJson(sb, q);
            sb.Append("}");
            return sb.ToString();
        }

        private static string FetchQuotesJson(string symbolsParam, bool noCache)
        {
            List<string> requested = new List<string>();
            if (!string.IsNullOrEmpty(symbolsParam))
            {
                string[] rawParts = symbolsParam.Split(',');
                foreach (string raw in rawParts)
                {
                    string s = CleanSymbol(raw);
                    if (s.Length > 0 && !requested.Contains(s))
                        requested.Add(s);
                    if (requested.Count >= 40) break;
                }
            }

            Dictionary<string, CachedQuote> results = new Dictionary<string, CachedQuote>(StringComparer.OrdinalIgnoreCase);
            List<string> toFetch = new List<string>();

            lock (CacheLock)
            {
                foreach (string sym in requested)
                {
                    CachedQuote cached;
                    if (!noCache && QuoteCache.TryGetValue(sym, out cached) &&
                        (DateTime.UtcNow - cached.FetchedUtc).TotalSeconds < 45)
                    {
                        results[sym] = cached;
                    }
                    else
                    {
                        toFetch.Add(sym);
                    }
                }
            }

            if (toFetch.Count > 0)
            {
                // Not disposed on purpose: after the 9 s wait a slow fetch can still call Set(), and Set() on a
                // disposed handle throws on a pool thread, which would end the whole process.
                ManualResetEvent done = new ManualResetEvent(false);
                {
                    int remaining = toFetch.Count;
                    foreach (string sym in toFetch)
                    {
                        string ticker = sym;
                        ThreadPool.QueueUserWorkItem(delegate(object unused)
                        {
                            try
                            {
                                CachedQuote q = GetOrFetchQuote(ticker, noCache);
                                if (q != null)
                                {
                                    lock (CacheLock) { results[ticker] = q; }
                                }
                            }
                            finally
                            {
                                if (Interlocked.Decrement(ref remaining) == 0)
                                    done.Set();
                            }
                        });
                    }
                    done.WaitOne(9000);
                }
            }

            StringBuilder sb = new StringBuilder();
            sb.Append("{\"asOf\":\"").Append(DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ", CultureInfo.InvariantCulture)).Append("\",\"quotes\":{");
            bool first = true;
            lock (CacheLock)
            {
                foreach (KeyValuePair<string, CachedQuote> kv in results)
                {
                    if (!first) sb.Append(",");
                    first = false;
                    sb.Append("\"").Append(JsonEscape(kv.Key)).Append("\":");
                    AppendQuoteJson(sb, kv.Value);
                }
            }
            sb.Append("}}");
            return sb.ToString();
        }

        private static string FetchSearchJson(string rawQuery)
        {
            string q = (rawQuery ?? "").Trim();
            if (q.Length == 0) return "{\"query\":\"\",\"results\":[]}";
            if (q.Length > 48) q = q.Substring(0, 48);

            string cacheKey = q.ToUpperInvariant();
            lock (CacheLock)
            {
                CachedSearch cached;
                if (SearchCache.TryGetValue(cacheKey, out cached) &&
                    (DateTime.UtcNow - cached.FetchedUtc).TotalSeconds < 300)
                {
                    return cached.Json;
                }
            }

            string[] hosts = new string[] { "query1.finance.yahoo.com", "query2.finance.yahoo.com" };
            string body = null;
            foreach (string host in hosts)
            {
                try
                {
                    string url = "https://" + host + "/v1/finance/search?q=" + Uri.EscapeDataString(q) +
                                 "&quotesCount=14&newsCount=0&enableFuzzyQuery=true";
                    body = HttpGetText(url, 4500);
                    if (!string.IsNullOrEmpty(body) && body.IndexOf("\"quotes\"", StringComparison.OrdinalIgnoreCase) >= 0)
                        break;
                }
                catch { }
            }

            if (string.IsNullOrEmpty(body))
                return "{\"query\":\"" + JsonEscape(q) + "\",\"results\":[]}";

            List<string> items = ParseYahooSearchQuotes(body);
            StringBuilder sb = new StringBuilder();
            sb.Append("{\"query\":\"").Append(JsonEscape(q)).Append("\",\"results\":[");
            for (int i = 0; i < items.Count; i++)
            {
                if (i > 0) sb.Append(",");
                sb.Append(items[i]);
            }
            sb.Append("]}");
            string resultJson = sb.ToString();

            lock (CacheLock)
            {
                if (SearchCache.Count > 200) SearchCache.Clear();
                CachedSearch entry = new CachedSearch();
                entry.Json = resultJson;
                entry.FetchedUtc = DateTime.UtcNow;
                SearchCache[cacheKey] = entry;
            }
            return resultJson;
        }

        private static List<string> ParseYahooSearchQuotes(string body)
        {
            List<string> results = new List<string>();
            HashSet<string> seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            int arrStart = body.IndexOf("\"quotes\"", StringComparison.OrdinalIgnoreCase);
            if (arrStart < 0) return results;
            int openBracket = body.IndexOf('[', arrStart);
            if (openBracket < 0) return results;

            int depth = 0;
            bool inStr = false;
            bool esc = false;
            int objStart = -1;

            for (int i = openBracket + 1; i < body.Length; i++)
            {
                char c = body[i];
                if (inStr)
                {
                    if (esc) { esc = false; }
                    else if (c == '\\') { esc = true; }
                    else if (c == '"') { inStr = false; }
                    continue;
                }
                if (c == '"') inStr = true;
                else if (c == '{')
                {
                    if (depth == 0) objStart = i;
                    depth++;
                }
                else if (c == '}')
                {
                    depth--;
                    if (depth == 0 && objStart >= 0)
                    {
                        string obj = body.Substring(objStart, i - objStart + 1);
                        objStart = -1;
                        string sym = ExtractJsonString(obj, "symbol");
                        if (string.IsNullOrEmpty(sym)) continue;
                        sym = sym.Trim().ToUpperInvariant();
                        if (sym.Length == 0 || sym.Length > 15 || seen.Contains(sym)) continue;

                        string quoteType = ExtractJsonString(obj, "quoteType");
                        string typeLabel = MapQuoteType(quoteType);
                        if (string.IsNullOrEmpty(typeLabel)) continue;

                        string name = ExtractJsonString(obj, "longname");
                        if (string.IsNullOrEmpty(name)) name = ExtractJsonString(obj, "shortname");
                        if (string.IsNullOrEmpty(name)) name = sym;
                        string exchange = ExtractJsonString(obj, "exchDisp");
                        if (string.IsNullOrEmpty(exchange)) exchange = ExtractJsonString(obj, "exchange");

                        seen.Add(sym);
                        StringBuilder item = new StringBuilder();
                        item.Append("{\"symbol\":\"").Append(JsonEscape(sym)).Append("\",");
                        item.Append("\"name\":\"").Append(JsonEscape(UnescapeJsonText(name))).Append("\",");
                        item.Append("\"type\":\"").Append(JsonEscape(typeLabel)).Append("\",");
                        item.Append("\"exchange\":\"").Append(JsonEscape(UnescapeJsonText(exchange))).Append("\"}");
                        results.Add(item.ToString());
                        if (results.Count >= 12) break;
                    }
                }
                else if (c == ']' && depth == 0) break;
            }
            return results;
        }

        private static string MapQuoteType(string qt)
        {
            if (string.IsNullOrEmpty(qt)) return "";
            string u = qt.Trim().ToUpperInvariant();
            if (u == "EQUITY") return "Stock";
            if (u == "ETF") return "ETF";
            if (u == "MUTUALFUND") return "Mutual Fund";
            if (u == "CRYPTOCURRENCY") return "Crypto";
            if (u == "INDEX") return "Index";
            if (u == "FUND") return "Fund";
            return "";
        }

        private static CachedQuote FetchYahooQuote(string sym)
        {
            string yahooSym = sym == "BRKB" ? "BRK-B" : sym;
            string[] hosts = new string[] { "query1.finance.yahoo.com", "query2.finance.yahoo.com" };

            foreach (string host in hosts)
            {
                try
                {
                    string url = "https://" + host + "/v8/finance/chart/" + Uri.EscapeDataString(yahooSym) + "?interval=1d&range=5d";
                    string body = HttpGetText(url, 4500);
                    if (string.IsNullOrEmpty(body)) continue;

                    double price = ExtractJsonDouble(body, "regularMarketPrice");
                    double prev = ExtractJsonDouble(body, "chartPreviousClose");
                    if (prev <= 0) prev = ExtractJsonDouble(body, "previousClose");
                    long mktTime = ExtractJsonLong(body, "regularMarketTime");

                    if (price > 0)
                    {
                        string name = UnescapeJsonText(ExtractJsonString(body, "shortName"));
                        if (string.IsNullOrEmpty(name)) name = UnescapeJsonText(ExtractJsonString(body, "longName"));
                        string exch = UnescapeJsonText(ExtractJsonString(body, "fullExchangeName"));
                        if (string.IsNullOrEmpty(exch)) exch = UnescapeJsonText(ExtractJsonString(body, "exchangeName"));
                        string itype = MapQuoteType(ExtractJsonString(body, "instrumentType"));
                        string curr = ExtractJsonString(body, "currency");

                        CachedQuote q = new CachedQuote();
                        q.Symbol = sym;
                        q.Price = Math.Round(price, 2);
                        q.Open = Math.Round(prev > 0 ? prev : price, 2);
                        q.MarketTime = mktTime;
                        q.Name = string.IsNullOrEmpty(name) ? sym : name;
                        q.Exchange = exch;
                        q.QuoteType = string.IsNullOrEmpty(itype) ? "Stock" : itype;
                        q.Currency = string.IsNullOrEmpty(curr) ? "USD" : curr;
                        q.Source = "Yahoo Finance";
                        q.FetchedUtc = DateTime.UtcNow;
                        return q;
                    }
                }
                catch { }
            }
            return null;
        }

        private static CachedQuote FetchNasdaqQuote(string sym)
        {
            if (sym.Contains(".") || sym.Contains("^") || sym.Contains("=")) return null;
            string[] classes = new string[] { "stocks", "etf" };
            foreach (string assetClass in classes)
            {
                try
                {
                    string url = "https://api.nasdaq.com/api/quote/" + Uri.EscapeDataString(sym) + "/info?assetclass=" + assetClass;
                    string body = HttpGetText(url, 4000);
                    if (string.IsNullOrEmpty(body)) continue;

                    string lastStr = ExtractJsonString(body, "lastSalePrice").Replace("$", "").Replace(",", "").Trim();
                    double price;
                    if (double.TryParse(lastStr, NumberStyles.Any, CultureInfo.InvariantCulture, out price) && price > 0)
                    {
                        string netStr = ExtractJsonString(body, "netChange").Replace("$", "").Replace(",", "").Replace("+", "").Trim();
                        double netChg;
                        double prev = double.TryParse(netStr, NumberStyles.Any, CultureInfo.InvariantCulture, out netChg)
                            ? price - netChg : price;
                        string name = UnescapeJsonText(ExtractJsonString(body, "companyName"));
                        string exch = UnescapeJsonText(ExtractJsonString(body, "exchange"));

                        CachedQuote q = new CachedQuote();
                        q.Symbol = sym;
                        q.Price = Math.Round(price, 2);
                        q.Open = Math.Round(prev > 0 ? prev : price, 2);
                        q.MarketTime = 0;
                        q.Name = string.IsNullOrEmpty(name) ? sym : name;
                        q.Exchange = exch;
                        q.QuoteType = assetClass == "etf" ? "ETF" : "Stock";
                        q.Currency = "USD";
                        q.Source = "Nasdaq Delayed";
                        q.FetchedUtc = DateTime.UtcNow;
                        return q;
                    }
                }
                catch { }
            }
            return null;
        }

        private static CachedQuote FetchStooqQuote(string sym)
        {
            try
            {
                string stooqSym = (sym == "BRKB" ? "brk-b" : sym.ToLowerInvariant().Replace('.', '-')) + ".us";
                string url = "https://stooq.com/q/l/?s=" + Uri.EscapeDataString(stooqSym) + "&f=sd2t2ohlcv&h&e=csv";
                string csv = HttpGetText(url, 4000);
                if (string.IsNullOrEmpty(csv)) return null;

                string[] lines = csv.Split(new char[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
                if (lines.Length < 2) return null;
                string[] cols = lines[1].Split(',');
                if (cols.Length < 7) return null;

                double openVal, closeVal;
                if (double.TryParse(cols[6], NumberStyles.Any, CultureInfo.InvariantCulture, out closeVal) && closeVal > 0)
                {
                    if (!double.TryParse(cols[3], NumberStyles.Any, CultureInfo.InvariantCulture, out openVal) || openVal <= 0)
                        openVal = closeVal;
                    CachedQuote q = new CachedQuote();
                    q.Symbol = sym;
                    q.Price = Math.Round(closeVal, 2);
                    q.Open = Math.Round(openVal, 2);
                    q.MarketTime = 0;
                    q.Name = sym;
                    q.Exchange = "US";
                    q.QuoteType = "Stock";
                    q.Currency = "USD";
                    q.Source = "Stooq Delayed";
                    q.FetchedUtc = DateTime.UtcNow;
                    return q;
                }
            }
            catch { }
            return null;
        }

        private static string HttpGetText(string url, int timeoutMs)
        {
            HttpWebRequest req = (HttpWebRequest)WebRequest.Create(url);
            req.Method = "GET";
            req.Timeout = timeoutMs;
            req.ReadWriteTimeout = timeoutMs;
            req.UserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36";
            req.Accept = "application/json,text/csv,*/*";
            using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
            using (StreamReader sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
            {
                return sr.ReadToEnd();
            }
        }

        private static string ExtractJsonString(string json, string key)
        {
            Match m = Regex.Match(json, "\"" + Regex.Escape(key) + "\"\\s*:\\s*\"((?:\\\\.|[^\"\\\\])*)\"");
            return m.Success ? m.Groups[1].Value : "";
        }

        private static string UnescapeJsonText(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            string t = s.Replace("\\\"", "\"").Replace("\\\\", "\\").Replace("\\/", "/");
            t = Regex.Replace(t, @"\\u([0-9a-fA-F]{4})", delegate(Match m)
            {
                int code;
                if (int.TryParse(m.Groups[1].Value, NumberStyles.HexNumber, CultureInfo.InvariantCulture, out code))
                    return ((char)code).ToString();
                return m.Value;
            });
            return t;
        }

        private static double ExtractJsonDouble(string json, string key)
        {
            Match m = Regex.Match(json, "\"" + Regex.Escape(key) + "\"\\s*:\\s*(-?[0-9]+(?:\\.[0-9]+)?)");
            double v;
            if (m.Success && double.TryParse(m.Groups[1].Value, NumberStyles.Any, CultureInfo.InvariantCulture, out v))
                return v;
            return -1;
        }

        private static long ExtractJsonLong(string json, string key)
        {
            Match m = Regex.Match(json, "\"" + Regex.Escape(key) + "\"\\s*:\\s*([0-9]+)");
            long v;
            if (m.Success && long.TryParse(m.Groups[1].Value, NumberStyles.Any, CultureInfo.InvariantCulture, out v))
                return v;
            return 0;
        }

        private static void WriteJson(NetworkStream stream, string json)
        {
            WriteResponse(stream, "200 OK", "application/json; charset=utf-8", Encoding.UTF8.GetBytes(json));
        }

        private static void WriteResponse(NetworkStream stream, string status, string contentType, byte[] body)
        {
            WriteResponse(stream, status, contentType, body, true);
        }

        private static void WriteResponse(NetworkStream stream, string status, string contentType, byte[] body, bool allowWildcardCors)
        {
            string corsHeader = allowWildcardCors ? "Access-Control-Allow-Origin: *\r\n" : "";
            string headers =
                "HTTP/1.1 " + status + "\r\n" +
                "Content-Type: " + contentType + "\r\n" +
                "Content-Length: " + body.Length.ToString(CultureInfo.InvariantCulture) + "\r\n" +
                "Cache-Control: no-store\r\n" +
                corsHeader +
                "Connection: close\r\n\r\n";
            byte[] headerBytes = Encoding.ASCII.GetBytes(headers);
            stream.Write(headerBytes, 0, headerBytes.Length);
            stream.Write(body, 0, body.Length);
            stream.Flush();
        }
    }
}
