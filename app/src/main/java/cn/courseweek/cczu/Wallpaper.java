package cn.courseweek.cczu;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.net.Uri;
import android.util.AtomicFile;
import android.webkit.WebResourceResponse;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;

final class Wallpaper {
    private static final int MAX_EDGE = 2048;
    private final Context context;
    private final AtomicFile image;

    Wallpaper(Context context) {
        this.context = context;
        image = new AtomicFile(new File(context.getFilesDir(), "wallpaper.jpg"));
    }

    synchronized String revision() {
        long revision = image.getBaseFile().lastModified();
        return revision > 0 ? Long.toString(revision) : "";
    }

    synchronized WebResourceResponse response() throws IOException {
        return new WebResourceResponse("image/jpeg", null, 200, "OK",
                Collections.singletonMap("Cache-Control", "no-store"), image.openRead());
    }

    synchronized void clear() {
        image.delete();
    }

    private InputStream open(Uri uri) throws IOException {
        InputStream in = context.getContentResolver().openInputStream(uri);
        if (in == null) throw new IOException("Image is unavailable");
        return in;
    }

    synchronized void save(Uri uri) throws IOException {
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        try (InputStream in = open(uri)) {
            BitmapFactory.decodeStream(in, null, options);
        }
        if (options.outWidth < 1 || options.outHeight < 1) throw new IOException("Invalid image");
        options.inJustDecodeBounds = false;
        options.inSampleSize = 1;
        while (Math.max(options.outWidth, options.outHeight) / options.inSampleSize > MAX_EDGE) {
            options.inSampleSize *= 2;
        }
        Bitmap source;
        try (InputStream in = open(uri)) {
            source = BitmapFactory.decodeStream(in, null, options);
        }
        if (source == null) throw new IOException("Could not decode image");
        Bitmap result = source;
        try {
            Matrix transform = orientation(uri);
            if (!transform.isIdentity()) {
                result = Bitmap.createBitmap(source, 0, 0, source.getWidth(), source.getHeight(), transform, true);
            }
            FileOutputStream out = image.startWrite();
            try {
                if (!result.compress(Bitmap.CompressFormat.JPEG, 87, out)) throw new IOException("JPEG encoding failed");
                image.finishWrite(out);
            } catch (IOException | RuntimeException e) {
                image.failWrite(out);
                throw e;
            }
        } finally {
            if (result != source) result.recycle();
            source.recycle();
        }
    }

    private Matrix orientation(Uri uri) {
        Matrix matrix = new Matrix();
        try (InputStream in = open(uri)) {
            int orientation = new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1);
            switch (orientation) {
                case 2: matrix.setScale(-1, 1); break;
                case 3: matrix.setRotate(180); break;
                case 4: matrix.setScale(1, -1); break;
                case 5: matrix.setRotate(90); matrix.postScale(-1, 1); break;
                case 6: matrix.setRotate(90); break;
                case 7: matrix.setRotate(270); matrix.postScale(-1, 1); break;
                case 8: matrix.setRotate(270); break;
            }
        } catch (IOException ignored) {
            // Some supported image formats do not have EXIF metadata.
        }
        return matrix;
    }
}
