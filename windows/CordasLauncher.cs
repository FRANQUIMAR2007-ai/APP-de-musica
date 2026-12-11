using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Windows.Forms;

internal static class CordasLauncher
{
    private const int Port = 47321;
    private const string Address = "http://127.0.0.1:47321/";
    private const string InstanceName = "Local\\Cordas-Launcher-47321";

    private static readonly Dictionary<string, string> ContentTypes = new Dictionary<string, string>
    {
        { "/index.html", "text/html; charset=utf-8" },
        { "/style.css", "text/css; charset=utf-8" },
        { "/app.mjs", "text/javascript; charset=utf-8" },
        { "/music.mjs", "text/javascript; charset=utf-8" },
        { "/transcribe-worker.mjs", "text/javascript; charset=utf-8" },
        { "/transcription.mjs", "text/javascript; charset=utf-8" },
        { "/icon.svg", "image/svg+xml" },
        { "/mapa-exemplo.json", "application/json; charset=utf-8" },
        { "/referencia-1.mp3", "audio/mpeg" },
        { "/referencia-2.mp3", "audio/mpeg" },
        { "/referencia-3.mp3", "audio/mpeg" },
        { "/referencia-4.mp3", "audio/mpeg" },
        { "/referencia-5.mp3", "audio/mpeg" },
        { "/referencia-6.mp3", "audio/mpeg" }
    };

    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        bool firstInstance;
        using (var instance = new Mutex(true, InstanceName, out firstInstance))
        {
            if (!firstInstance)
            {
                OpenApp();
                return;
            }

            var server = new TcpListener(IPAddress.Loopback, Port);
            try
            {
                server.Start();
            }
            catch (SocketException)
            {
                MessageBox.Show("Não foi possível iniciar o Cordas. Feche o programa que usa a porta " + Port + " e tente novamente.", "Cordas", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return;
            }

            var worker = new Thread(() => Listen(server)) { IsBackground = true };
            worker.Start();
            try
            {
                using (var window = new Form { Text = "Cordas", ClientSize = new Size(375, 128), StartPosition = FormStartPosition.CenterScreen, FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false })
                using (var label = new Label { Text = "O Cordas está aberto no navegador.\nMantenha esta janela aberta enquanto joga.", AutoSize = true, Location = new Point(20, 18) })
                using (var open = new Button { Text = "Abrir Cordas", AutoSize = true, Location = new Point(20, 76) })
                {
                    window.Controls.Add(label);
                    window.Controls.Add(open);
                    window.Shown += (sender, args) => OpenApp();
                    open.Click += (sender, args) => OpenApp();
                    Application.Run(window);
                }
            }
            finally
            {
                server.Stop();
            }
        }
    }

    private static void OpenApp()
    {
        try
        {
            Process.Start(new ProcessStartInfo(Address) { UseShellExecute = true });
        }
        catch (System.ComponentModel.Win32Exception)
        {
            MessageBox.Show("Abra " + Address + " no seu navegador.", "Cordas");
        }
    }

    private static void Listen(TcpListener server)
    {
        try
        {
            while (true)
            {
                TcpClient client = server.AcceptTcpClient();
                ThreadPool.QueueUserWorkItem(state => Reply(client));
            }
        }
        catch (SocketException) { }
        catch (InvalidOperationException) { }
    }

    private static void Reply(TcpClient client)
    {
        using (client)
        {
            client.ReceiveTimeout = 2000;
            client.SendTimeout = 2000;
            try
            {
                NetworkStream stream = client.GetStream();
                var header = new StringBuilder();
                while (header.Length < 8192)
                {
                    int next = stream.ReadByte();
                    if (next < 0) return;
                    header.Append((char)next);
                    int end = header.Length;
                    if (end >= 4 && header[end - 4] == '\r' && header[end - 3] == '\n' && header[end - 2] == '\r' && header[end - 1] == '\n') break;
                }

                string[] request = header.ToString().Split(new[] { "\r\n" }, StringSplitOptions.None)[0].Split(' ');
                if (request.Length != 3 || (request[0] != "GET" && request[0] != "HEAD"))
                {
                    WriteHeader(stream, "400 Bad Request", "text/plain", 0);
                    return;
                }

                string path = request[1].Split('?')[0];
                if (path == "/") path = "/index.html";
                string contentType;
                if (!ContentTypes.TryGetValue(path, out contentType))
                {
                    WriteHeader(stream, "404 Not Found", "text/plain", 0);
                    return;
                }

                using (Stream asset = Assembly.GetExecutingAssembly().GetManifestResourceStream(path.Substring(1)))
                {
                    WriteHeader(stream, "200 OK", contentType, asset.Length);
                    if (request[0] == "GET") asset.CopyTo(stream);
                }
            }
            catch (IOException) { }
            catch (SocketException) { }
        }
    }

    private static void WriteHeader(Stream stream, string status, string contentType, long length)
    {
        byte[] header = Encoding.ASCII.GetBytes("HTTP/1.1 " + status + "\r\nContent-Type: " + contentType
            + "\r\nContent-Length: " + length + "\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n");
        stream.Write(header, 0, header.Length);
    }
}
