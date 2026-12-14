package foxy.date;

import android.app.Activity;
import android.app.DatePickerDialog;
import android.app.Dialog;
import android.app.TimePickerDialog;
import android.content.DialogInterface;
import android.content.res.Configuration;
import android.os.Bundle;
import android.text.format.DateFormat;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Calendar;

public final class DatePickerActivity extends Activity {
    private final Calendar selected = Calendar.getInstance();
    private String request;
    private boolean choosingTime;
    private boolean answered;
    private Dialog currentDialog;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        request = getIntent().getStringExtra("request");
        if (request == null || !request.matches("[0-9]{1,16}-[0-9]{1,18}")) {
            finish();
            return;
        }
        if (state != null) {
            selected.setTimeInMillis(state.getLong("date", System.currentTimeMillis()));
            choosingTime = state.getBoolean("time");
        } else {
            try {
                long initial = Long.parseLong(getIntent().getStringExtra("initial"));
                if (initial > 0) selected.setTimeInMillis(initial);
            } catch (NumberFormatException ignored) {
                // The default is the current local date and time.
            }
        }
        if (choosingTime) showTime(); else showDate();
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putLong("date", selected.getTimeInMillis());
        state.putBoolean("time", choosingTime);
    }

    @Override protected void onDestroy() {
        if (currentDialog != null) {
            currentDialog.setOnCancelListener(null);
            currentDialog.dismiss();
        }
        super.onDestroy();
    }

    private int dialogTheme() {
        int mode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return mode == Configuration.UI_MODE_NIGHT_YES
                ? android.R.style.Theme_Material_Dialog_Alert
                : android.R.style.Theme_Material_Light_Dialog_Alert;
    }

    private void showDate() {
        DatePickerDialog dialog = new DatePickerDialog(this, dialogTheme(), (view, year, month, day) -> {
            selected.set(year, month, day);
            choosingTime = true;
            showTime();
        }, selected.get(Calendar.YEAR), selected.get(Calendar.MONTH), selected.get(Calendar.DAY_OF_MONTH));
        dialog.setButton(DialogInterface.BUTTON_NEGATIVE, getText(android.R.string.cancel), (view, which) -> complete(null));
        dialog.setOnCancelListener(view -> complete(null));
        currentDialog = dialog;
        dialog.show();
    }

    private void showTime() {
        TimePickerDialog dialog = new TimePickerDialog(this, dialogTheme(), (view, hour, minute) -> {
            selected.set(Calendar.HOUR_OF_DAY, hour);
            selected.set(Calendar.MINUTE, minute);
            selected.set(Calendar.SECOND, 0);
            selected.set(Calendar.MILLISECOND, 0);
            complete(selected.getTimeInMillis());
        }, selected.get(Calendar.HOUR_OF_DAY), selected.get(Calendar.MINUTE), DateFormat.is24HourFormat(this));
        dialog.setButton(DialogInterface.BUTTON_NEGATIVE, getText(android.R.string.cancel), (view, which) -> complete(null));
        dialog.setOnCancelListener(view -> complete(null));
        currentDialog = dialog;
        dialog.show();
    }

    private void complete(Long value) {
        if (answered) return;
        answered = true;
        File directory = new File(getFilesDir(), "foxy-activity-date");
        File partial = new File(directory, request + ".tmp");
        File result = new File(directory, request + ".result");
        try (FileOutputStream file = new FileOutputStream(partial)) {
            String response = value == null ? "cancel" : value.toString();
            file.write(response.getBytes(StandardCharsets.UTF_8));
        } catch (IOException ignored) {
            partial.delete();
        }
        if (partial.isFile() && !partial.renameTo(result)) partial.delete();
        finish();
    }
}
