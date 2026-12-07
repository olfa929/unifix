package tn.istmt.unifix;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.List;

/**
 * UniFix for Android: the UniFix web platform in a full-screen WebView, with native photo
 * picking and camera capture, Android printing for the management review, and external
 * links handed to the browser. The site itself is always the live deployment.
 */
public class MainActivity extends Activity {
    static final String HOST = "unifix-istmt.vercel.app";
    static final String HOME = "https://" + HOST + "/";
    private static final int PICK_FILES = 41;

    private WebView web;
    private ValueCallback<Uri[]> pendingUpload;
    private Uri cameraPhoto;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xFFF7F8FC);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSupportZoom(false);
        s.setUserAgentString(s.getUserAgentString() + " UniFixAndroid/1.0");

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if ("https".equals(url.getScheme()) && HOST.equals(url.getHost())) return false;
                openExternally(url);
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                // window.print() is a no-op in a WebView; route it to Android's print service.
                if (url != null && url.startsWith(HOME)) {
                    view.evaluateJavascript("window.print=function(){UniFixAndroid.print();};", null);
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showOffline();
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (pendingUpload != null) pendingUpload.onReceiveValue(null);
                pendingUpload = callback;
                return chooseFiles(params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            }
        });

        // Registers are generated in the page as blob downloads, which a WebView cannot save.
        web.setDownloadListener((url, userAgent, disposition, mimeType, length) -> {
            if (url.startsWith("blob:")) {
                Toast.makeText(this, R.string.download_in_browser, Toast.LENGTH_LONG).show();
            } else {
                openExternally(Uri.parse(url));
            }
        });

        web.addJavascriptInterface(new Bridge(), "UniFixAndroid");

        if (state != null && web.restoreState(state) != null) return;
        web.loadUrl(startUrl(getIntent()));
    }

    private String startUrl(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (data != null && "https".equals(data.getScheme()) && HOST.equals(data.getHost())) return data.toString();
        return HOME;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent.getData() != null) web.loadUrl(startUrl(intent));
    }

    private void openExternally(Uri url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, url));
        } catch (ActivityNotFoundException ignored) {
            Toast.makeText(this, url.toString(), Toast.LENGTH_LONG).show();
        }
    }

    private boolean chooseFiles(boolean multiple) {
        Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
        pick.addCategory(Intent.CATEGORY_OPENABLE);
        pick.setType("image/*");
        pick.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/jpeg", "image/png", "image/webp"});
        if (multiple) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);

        List<Intent> extra = new ArrayList<>();
        cameraPhoto = null;
        // Camera capture without storage permissions (Android 10+ writes straight to MediaStore).
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Images.Media.DISPLAY_NAME, "UniFix_" + System.currentTimeMillis() + ".jpg");
                values.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
                values.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/UniFix");
                cameraPhoto = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                if (cameraPhoto != null) {
                    Intent camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                    camera.putExtra(MediaStore.EXTRA_OUTPUT, cameraPhoto);
                    camera.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                    if (camera.resolveActivity(getPackageManager()) != null) extra.add(camera);
                }
            } catch (RuntimeException ignored) {
                cameraPhoto = null;
            }
        }
        Intent chooser = Intent.createChooser(pick, getString(R.string.choose_photo));
        chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, extra.toArray(new Intent[0]));
        try {
            startActivityForResult(chooser, PICK_FILES);
            return true;
        } catch (ActivityNotFoundException e) {
            pendingUpload.onReceiveValue(null);
            pendingUpload = null;
            return false;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != PICK_FILES || pendingUpload == null) return;
        Uri[] result = null;
        if (resultCode == RESULT_OK) {
            if (data != null && data.getClipData() != null) {
                int count = data.getClipData().getItemCount();
                result = new Uri[count];
                for (int i = 0; i < count; i++) result[i] = data.getClipData().getItemAt(i).getUri();
            } else if (data != null && data.getData() != null) {
                result = new Uri[]{data.getData()};
            } else if (cameraPhoto != null) {
                result = new Uri[]{cameraPhoto};
                cameraPhoto = null;
            }
        }
        // Remove the empty camera entry when the photo came from the gallery or was cancelled.
        if (cameraPhoto != null) {
            try { getContentResolver().delete(cameraPhoto, null, null); } catch (RuntimeException ignored) { }
            cameraPhoto = null;
        }
        pendingUpload.onReceiveValue(result);
        pendingUpload = null;
    }

    private void showOffline() {
        String html = "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'>"
            + "<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f7f8fc;font-family:sans-serif;color:#191b32;text-align:center}"
            + "div{padding:24px;max-width:320px}h1{font-size:22px;margin:0 0 8px}p{color:#606579;line-height:1.5}"
            + "a{display:inline-block;margin-top:12px;padding:12px 20px;border-radius:10px;background:#5141a8;color:#fff;text-decoration:none;font-weight:600}</style></head>"
            + "<body><div><h1>" + getString(R.string.offline_title) + "</h1><p>" + getString(R.string.offline_text) + "</p>"
            + "<a href='" + HOME + "'>" + getString(R.string.retry) + "</a></div></body></html>";
        web.loadDataWithBaseURL(HOME, html, "text/html", "utf-8", HOME);
    }

    /** Called from the page; exposed only to the UniFix site (other hosts open in the browser). */
    private class Bridge {
        @JavascriptInterface
        public void print() {
            runOnUiThread(() -> {
                PrintManager printer = (PrintManager) getSystemService(PRINT_SERVICE);
                if (printer != null) {
                    printer.print("UniFix", web.createPrintDocumentAdapter("UniFix"), new PrintAttributes.Builder().build());
                }
            });
        }
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
