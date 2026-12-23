package com.matthewvize.shopguide;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;

public class PhotoProvider extends ContentProvider {
    static final String AUTHORITY = "com.matthewvize.shopguide.photos";

    static File photoDir(Context context) {
        File dir = new File(context.getCacheDir(), "photos");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    static Uri createTempPhotoUri(Context context) throws IOException {
        File file = File.createTempFile("capture_", ".jpg", photoDir(context));
        return new Uri.Builder()
            .scheme("content")
            .authority(AUTHORITY)
            .appendPath(file.getName())
            .build();
    }

    private File resolveSafeFile(Uri uri) throws FileNotFoundException {
        Context context = getContext();
        if (context == null || uri == null) throw new FileNotFoundException("Missing context");
        String name = uri.getLastPathSegment();
        if (name == null || !name.matches("[A-Za-z0-9._-]+")) {
            throw new FileNotFoundException("Invalid photo name");
        }
        try {
            File dir = photoDir(context).getCanonicalFile();
            File target = new File(dir, name).getCanonicalFile();
            if (!target.getPath().startsWith(dir.getPath() + File.separator)) {
                throw new FileNotFoundException("Invalid path");
            }
            return target;
        } catch (IOException e) {
            throw new FileNotFoundException("Unreadable path");
        }
    }

    @Override public boolean onCreate() {
        return true;
    }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File file = resolveSafeFile(uri);
        int flags = mode != null && mode.contains("w")
            ? (ParcelFileDescriptor.MODE_READ_WRITE | ParcelFileDescriptor.MODE_CREATE)
            : ParcelFileDescriptor.MODE_READ_ONLY;
        return ParcelFileDescriptor.open(file, flags);
    }

    @Override public String getType(Uri uri) {
        return "image/jpeg";
    }

    @Override public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        return null;
    }

    @Override public Uri insert(Uri uri, ContentValues values) {
        return null;
    }

    @Override public int delete(Uri uri, String selection, String[] selectionArgs) {
        return 0;
    }

    @Override public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        return 0;
    }
}
