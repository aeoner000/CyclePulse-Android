package com.cyclepulse.timer.ui

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect

data class PermissionStatusItem(
    val title: String,
    val description: String,
    val granted: Boolean,
    val onRequest: () -> Unit
)

@Composable
fun PermissionGuideScreen(modifier: Modifier = Modifier) {
    val context = LocalContext.current
    var items by remember { mutableStateOf(inspectPermissions(context)) }

    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        items = inspectPermissions(context)
    }

    val grantedCount = items.count { it.granted }

    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 12.dp)
    ) {
        Text("系統權限檢查與引導", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(4.dp))
        Text(
            text = "已開啟 $grantedCount / ${items.size} · 確認背景計時與鎖屏喚醒權限完整就緒",
            color = if (grantedCount == items.size) Color(0xFF059669) else Color(0xFFD97706),
            fontSize = 13.sp,
            fontWeight = FontWeight.Medium
        )
        Spacer(Modifier.height(12.dp))

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            contentPadding = PaddingValues(bottom = 16.dp)
        ) {
            items(items) { item ->
                ElevatedCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(item.title, fontWeight = FontWeight.SemiBold)
                        Spacer(Modifier.height(4.dp))
                        Text(item.description, style = MaterialTheme.typography.bodySmall, color = Color(0xFF475569))
                        Spacer(Modifier.height(12.dp))
                        if (item.granted) {
                            Text("已開啟", color = Color(0xFF059669), fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                        } else {
                            Button(onClick = item.onRequest) { Text("前往系統設定開啟") }
                        }
                    }
                }
            }
        }
    }
}

private fun safeLaunchSettings(context: Context, intent: Intent) {
    runCatching { context.startActivity(intent) }.onFailure {
        val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.parse("package:${context.packageName}")
        }
        runCatching { context.startActivity(fallback) }
    }
}

private fun inspectPermissions(context: Context): List<PermissionStatusItem> {
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val powerManager = context.getSystemService(Context.POWER_SERVICE) as PowerManager
    val notificationManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    val notifGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED
    } else true

    val exactAlarmGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        alarmManager.canScheduleExactAlarms()
    } else true

    val fullScreenGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        notificationManager.canUseFullScreenIntent()
    } else true

    val batteryIgnored = powerManager.isIgnoringBatteryOptimizations(context.packageName)

    return listOf(
        PermissionStatusItem(
            title = "1. 通知權限 (POST_NOTIFICATIONS)",
            description = "顯示 Foreground Service 常駐計時與階段結束提醒。",
            granted = notifGranted,
            onRequest = {
                val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                    putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                }
                safeLaunchSettings(context, intent)
            }
        ),
        PermissionStatusItem(
            title = "2. 精準鬧鐘 (SCHEDULE_EXACT_ALARM)",
            description = "確保 Doze 深度待機時仍準點喚醒服務。",
            granted = exactAlarmGranted,
            onRequest = {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val intent = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                        data = Uri.parse("package:${context.packageName}")
                    }
                    safeLaunchSettings(context, intent)
                }
            }
        ),
        PermissionStatusItem(
            title = "3. 鎖屏全螢幕提醒 (USE_FULL_SCREEN_INTENT)",
            description = "螢幕關閉時自動亮屏並顯示手動確認介面。",
            granted = fullScreenGranted,
            onRequest = {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    val intent = Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT).apply {
                        data = Uri.parse("package:${context.packageName}")
                    }
                    safeLaunchSettings(context, intent)
                }
            }
        ),
        PermissionStatusItem(
            title = "4. 排除電池最佳化 (IGNORE_BATTERY_OPTIMIZATIONS)",
            description = "避免手機休眠或廠商省電策略殺掉背景服務。",
            granted = batteryIgnored,
            onRequest = {
                val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                    data = Uri.parse("package:${context.packageName}")
                }
                safeLaunchSettings(context, intent)
            }
        )
    )
}
