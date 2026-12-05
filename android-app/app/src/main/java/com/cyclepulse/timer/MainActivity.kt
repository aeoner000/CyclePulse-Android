package com.cyclepulse.timer

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.ViewList
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.lifecycle.ViewModelProvider
import com.cyclepulse.timer.data.TimerViewModel
import com.cyclepulse.timer.data.TimerViewModelFactory
import com.cyclepulse.timer.ui.PermissionGuideScreen
import com.cyclepulse.timer.ui.PresetsScreen
import com.cyclepulse.timer.ui.RulesAndAlertsScreen
import com.cyclepulse.timer.ui.TimerScreen

private enum class AppTab(val label: String) {
    TIMER("計時"),
    PRESETS("預設集"),
    RULES("提醒"),
    PERMISSIONS("權限")
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val viewModel = ViewModelProvider(
            this,
            TimerViewModelFactory(applicationContext)
        )[TimerViewModel::class.java]

        setContent {
            MaterialTheme {
                var selectedTab by remember { mutableStateOf(AppTab.TIMER) }

                Scaffold(
                    bottomBar = {
                        NavigationBar {
                            NavigationBarItem(
                                selected = selectedTab == AppTab.TIMER,
                                onClick = { selectedTab = AppTab.TIMER },
                                icon = { Icon(Icons.Filled.Timer, contentDescription = "計時") },
                                label = { Text(AppTab.TIMER.label) }
                            )
                            NavigationBarItem(
                                selected = selectedTab == AppTab.PRESETS,
                                onClick = { selectedTab = AppTab.PRESETS },
                                icon = { Icon(Icons.Filled.ViewList, contentDescription = "預設集") },
                                label = { Text(AppTab.PRESETS.label) }
                            )
                            NavigationBarItem(
                                selected = selectedTab == AppTab.RULES,
                                onClick = { selectedTab = AppTab.RULES },
                                icon = { Icon(Icons.Filled.Tune, contentDescription = "提醒") },
                                label = { Text(AppTab.RULES.label) }
                            )
                            NavigationBarItem(
                                selected = selectedTab == AppTab.PERMISSIONS,
                                onClick = { selectedTab = AppTab.PERMISSIONS },
                                icon = { Icon(Icons.Filled.Security, contentDescription = "權限") },
                                label = { Text(AppTab.PERMISSIONS.label) }
                            )
                        }
                    }
                ) { innerPadding ->
                    when (selectedTab) {
                        AppTab.TIMER -> TimerScreen(
                            viewModel = viewModel,
                            modifier = Modifier.padding(innerPadding)
                        )
                        AppTab.PRESETS -> PresetsScreen(
                            viewModel = viewModel,
                            onPresetSelected = { selectedTab = AppTab.TIMER },
                            modifier = Modifier.padding(innerPadding)
                        )
                        AppTab.RULES -> RulesAndAlertsScreen(
                            viewModel = viewModel,
                            modifier = Modifier.padding(innerPadding)
                        )
                        AppTab.PERMISSIONS -> PermissionGuideScreen(
                            modifier = Modifier.padding(innerPadding)
                        )
                    }
                }
            }
        }
    }
}
